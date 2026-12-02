//! Workspace service: lazy directory listing, file operations beyond the basics in
//! project.rs (copy / move / duplicate / import / permanent delete), file info for
//! viewers, and a filesystem watcher (`notify`) that emits `fs://changed`.
//! All paths are relative to the open project folder and validated by `resolve_inside`.

use crate::project::{current_root, display_path, resolve_inside, ProjectState};
use base64::Engine;
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};

#[derive(Default)]
pub struct WatchState(Mutex<Option<RecommendedWatcher>>);

#[derive(Serialize)]
pub struct DirEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
}

#[derive(Serialize)]
pub struct FileInfo {
    pub size: u64,
    pub is_dir: bool,
    /// True when the first 8 KB contain a NUL byte or invalid UTF-8.
    pub binary: bool,
    pub modified_ms: u64,
}

fn rel(root: &Path, p: &Path) -> String {
    p.strip_prefix(root)
        .unwrap_or(p)
        .components()
        .map(|c| c.as_os_str().to_string_lossy().to_string())
        .collect::<Vec<_>>()
        .join("/")
}

fn natural_key(s: &str) -> Vec<(u8, String, u64)> {
    // Split into text / number runs so "file10" sorts after "file2".
    let mut out = Vec::new();
    let mut buf = String::new();
    let mut num = false;
    for c in s.to_lowercase().chars() {
        let d = c.is_ascii_digit();
        if !buf.is_empty() && d != num {
            out.push(if num { (0, String::new(), buf.parse().unwrap_or(0)) } else { (1, buf.clone(), 0) });
            buf.clear();
        }
        num = d;
        buf.push(c);
    }
    if !buf.is_empty() {
        out.push(if num { (0, String::new(), buf.parse().unwrap_or(0)) } else { (1, buf, 0) });
    }
    out
}

/// One level of a folder. `exclude` = names to hide (files.exclude setting).
#[tauri::command]
pub fn ws_list_dir(state: State<ProjectState>, path: String, exclude: Vec<String>) -> Result<Vec<DirEntry>, String> {
    let root = current_root(&state)?;
    let dir = resolve_inside(&root, &path)?;
    let mut out = Vec::new();
    for e in fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if exclude.iter().any(|x| x == &name) {
            continue;
        }
        let Ok(ft) = e.file_type() else { continue };
        let is_dir = ft.is_dir() || (ft.is_symlink() && e.path().is_dir());
        out.push(DirEntry { path: rel(&root, &e.path()), name, is_dir });
    }
    out.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| natural_key(&a.name).cmp(&natural_key(&b.name))));
    Ok(out)
}

/// All files (recursive) for Quick Open, max 20k.
#[tauri::command]
pub fn ws_all_files(state: State<ProjectState>, exclude: Vec<String>) -> Result<Vec<String>, String> {
    let root = current_root(&state)?;
    let mut out = Vec::new();
    fn walk(root: &Path, dir: &Path, ex: &[String], out: &mut Vec<String>, depth: usize) {
        if depth > 16 || out.len() > 20000 {
            return;
        }
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if ex.iter().any(|x| x == &name) {
                continue;
            }
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_dir() {
                walk(root, &e.path(), ex, out, depth + 1);
            } else if ft.is_file() {
                out.push(rel(root, &e.path()));
            }
        }
    }
    walk(&root, &root, &exclude, &mut out, 0);
    Ok(out)
}

#[tauri::command]
pub fn ws_info(state: State<ProjectState>, path: String) -> Result<FileInfo, String> {
    let root = current_root(&state)?;
    let p = resolve_inside(&root, &path)?;
    let m = fs::metadata(&p).map_err(|e| format!("{path}: {e}"))?;
    let mut binary = false;
    if m.is_file() {
        use std::io::Read;
        let mut buf = vec![0u8; 8192];
        if let Ok(mut f) = fs::File::open(&p) {
            let n = f.read(&mut buf).unwrap_or(0);
            buf.truncate(n);
            binary = buf.contains(&0) || match std::str::from_utf8(&buf) {
                Ok(_) => false,
                Err(e) => e.error_len().is_some(), // a char cut at the 8 KB edge is fine
            };
        }
    }
    let modified_ms = m
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    Ok(FileInfo { size: m.len(), is_dir: m.is_dir(), binary, modified_ms })
}

/// File as a data: URL (image viewer). Max 30 MB.
#[tauri::command]
pub fn ws_read_data_url(state: State<ProjectState>, path: String) -> Result<String, String> {
    let root = current_root(&state)?;
    let p = resolve_inside(&root, &path)?;
    let bytes = fs::read(&p).map_err(|e| e.to_string())?;
    if bytes.len() > 30_000_000 {
        return Err("File is too large to preview".into());
    }
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "bmp" => "image/bmp",
        _ => "application/octet-stream",
    };
    Ok(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

fn copy_recursive(from: &Path, to: &Path) -> std::io::Result<()> {
    if from.is_dir() {
        fs::create_dir_all(to)?;
        for e in fs::read_dir(from)? {
            let e = e?;
            copy_recursive(&e.path(), &to.join(e.file_name()))?;
        }
        Ok(())
    } else {
        fs::copy(from, to).map(|_| ())
    }
}

/// "name copy.ext", "name copy 2.ext", … that doesn't exist yet in `dir`.
fn free_name(dir: &Path, name: &str) -> PathBuf {
    if !dir.join(name).exists() {
        return dir.join(name);
    }
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 => (&name[..i], &name[i..]),
        _ => (name, ""),
    };
    for n in 1.. {
        let cand = if n == 1 { format!("{stem} copy{ext}") } else { format!("{stem} copy {n}{ext}") };
        if !dir.join(&cand).exists() {
            return dir.join(cand);
        }
    }
    unreachable!()
}

/// Copy (or move) project paths into folder `dest`. Returns the new relative paths.
#[tauri::command]
pub fn ws_transfer(state: State<ProjectState>, sources: Vec<String>, dest: String, copy: bool) -> Result<Vec<String>, String> {
    let root = current_root(&state)?;
    let dest_dir = resolve_inside(&root, &dest)?;
    if !dest_dir.is_dir() {
        return Err(format!("{dest} is not a folder"));
    }
    let mut out = Vec::new();
    for s in sources {
        let src = resolve_inside(&root, &s)?;
        let name = src.file_name().ok_or("Bad path")?.to_string_lossy().to_string();
        if dest_dir.starts_with(&src) {
            return Err(format!("Can't put {name} inside itself"));
        }
        if !copy && src.parent() == Some(dest_dir.as_path()) {
            continue; // moving into the same folder is a no-op
        }
        let target = free_name(&dest_dir, &name);
        if copy {
            copy_recursive(&src, &target).map_err(|e| e.to_string())?;
        } else {
            fs::rename(&src, &target).or_else(|_| copy_recursive(&src, &target).and_then(|_| {
                if src.is_dir() { fs::remove_dir_all(&src) } else { fs::remove_file(&src) }
            })).map_err(|e| e.to_string())?;
        }
        out.push(rel(&root, &target));
    }
    Ok(out)
}

/// Copy files/folders from anywhere on disk (Windows Explorer drop) into project folder `dest`.
#[tauri::command]
pub fn ws_import(state: State<ProjectState>, sources: Vec<String>, dest: String) -> Result<Vec<String>, String> {
    let root = current_root(&state)?;
    let dest_dir = resolve_inside(&root, &dest)?;
    let mut out = Vec::new();
    for s in sources {
        let src = PathBuf::from(&s);
        let name = src.file_name().ok_or("Bad path")?.to_string_lossy().to_string();
        let target = free_name(&dest_dir, &name);
        copy_recursive(&src, &target).map_err(|e| format!("{name}: {e}"))?;
        out.push(rel(&root, &target));
    }
    Ok(out)
}

/// Delete without the Recycle Bin (Shift+Delete).
#[tauri::command]
pub fn ws_delete_permanent(state: State<ProjectState>, path: String) -> Result<(), String> {
    let root = current_root(&state)?;
    let p = resolve_inside(&root, &path)?;
    if p == root {
        return Err("Refusing to delete the project folder".into());
    }
    if p.is_dir() { fs::remove_dir_all(&p) } else { fs::remove_file(&p) }.map_err(|e| e.to_string())
}

/// Absolute OS path for a project-relative path (Copy Path, Reveal in Explorer).
#[tauri::command]
pub fn ws_abs_path(state: State<ProjectState>, path: String) -> Result<String, String> {
    let root = current_root(&state)?;
    Ok(display_path(&resolve_inside(&root, &path)?))
}

/// Start watching the open project; emits `fs://changed` with relative paths (batched ~250 ms).
#[tauri::command]
pub fn ws_watch(app: AppHandle, state: State<ProjectState>, watch: State<WatchState>) -> Result<(), String> {
    let root = current_root(&state)?;
    let (tx, rx) = mpsc::channel::<notify::Result<notify::Event>>();
    let mut w = notify::recommended_watcher(tx).map_err(|e| e.to_string())?;
    w.watch(&root, RecursiveMode::Recursive).map_err(|e| e.to_string())?;
    *watch.0.lock().unwrap() = Some(w); // dropping the old watcher ends its thread
    thread::spawn(move || {
        let skip = |r: &str| r == ".vi" || r.starts_with(".vi/") || r.contains("node_modules") || r.starts_with(".git/") || r == ".git";
        while let Ok(first) = rx.recv() {
            let mut batch = vec![first];
            while let Ok(ev) = rx.recv_timeout(Duration::from_millis(250)) {
                batch.push(ev);
                if batch.len() > 2000 {
                    break;
                }
            }
            let mut paths: Vec<String> = batch
                .into_iter()
                .flatten()
                .flat_map(|e| e.paths)
                .map(|p| rel(&root, &p))
                .filter(|r| !skip(r))
                .collect();
            paths.sort();
            paths.dedup();
            if !paths.is_empty() {
                let _ = app.emit("fs://changed", paths);
            }
        }
    });
    Ok(())
}

#[tauri::command]
pub fn ws_unwatch(watch: State<WatchState>) {
    *watch.0.lock().unwrap() = None;
}

/// Export a clean standalone Expo project (the preview project without node_modules/.expo).
#[tauri::command]
pub fn ws_export_expo(state: State<ProjectState>, dest: String) -> Result<String, String> {
    let root = current_root(&state)?;
    let src = root.join(".vi").join("expo");
    if !src.join("package.json").is_file() {
        return Err("Start the preview once first, so the Expo project exists.".into());
    }
    let name = root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "vi-app".into());
    let target = free_name(Path::new(&dest), &format!("{name}-expo"));
    fn copy_clean(from: &Path, to: &Path) -> std::io::Result<()> {
        fs::create_dir_all(to)?;
        for e in fs::read_dir(from)? {
            let e = e?;
            let n = e.file_name().to_string_lossy().to_string();
            if matches!(n.as_str(), "node_modules" | ".expo" | "web-build") || n.starts_with("dist") {
                continue;
            }
            if e.file_type()?.is_dir() { copy_clean(&e.path(), &to.join(&n))? } else { fs::copy(e.path(), to.join(&n)).map(|_| ())? }
        }
        Ok(())
    }
    copy_clean(&src, &target).map_err(|e| e.to_string())?;
    Ok(display_path(&target))
}
