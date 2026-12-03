//! Project folder handling: open / create, recent projects, and file operations.
//!
//! Every file command works on paths RELATIVE to the open project folder
//! (forward slashes, e.g. `screens/home.vi`). Anything that would leave the
//! folder (absolute paths, `..`, symlinks pointing outside) is rejected.

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

/// Folders never shown in the file tree.
const IGNORED: &[&str] = &[".vi", "node_modules", ".git", ".expo", "target", ".DS_Store", "Thumbs.db"];

#[derive(Default)]
pub struct ProjectState {
    /// Canonical path of the open project folder.
    pub root: Mutex<Option<PathBuf>>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ProjectInfo {
    pub path: String,
    pub name: String,
}

#[derive(Serialize)]
pub struct FileEntry {
    pub name: String,
    /// Relative to the project root, forward slashes.
    pub path: String,
    pub is_dir: bool,
    pub children: Vec<FileEntry>,
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/// Strip the Windows `\\?\` prefix that canonicalize adds, so paths look normal in the UI.
pub fn display_path(p: &Path) -> String {
    let s = p.to_string_lossy().to_string();
    s.strip_prefix(r"\\?\").map(|x| x.to_string()).unwrap_or(s)
}

pub fn canonical(p: &Path) -> Result<PathBuf, String> {
    fs::canonicalize(p).map_err(|e| format!("{}: {}", p.display(), e))
}

pub fn current_root(state: &ProjectState) -> Result<PathBuf, String> {
    state.root.lock().unwrap().clone().ok_or_else(|| "No project is open".to_string())
}

/// Check that `dir` (absolute, from the frontend) is the open project folder.
pub fn require_root(state: &ProjectState, dir: &str) -> Result<PathBuf, String> {
    let root = current_root(state)?;
    let given = canonical(Path::new(dir))?;
    if given != root {
        return Err("That folder is not the open project".into());
    }
    Ok(root)
}

/// Resolve a relative path inside `root`, rejecting anything that escapes it.
/// Works for paths that don't exist yet (checks the nearest existing ancestor).
pub fn resolve_inside(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let rel_path = Path::new(rel);
    let mut clean = PathBuf::new();
    for c in rel_path.components() {
        match c {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            _ => return Err(format!("Path not allowed: {rel}")),
        }
    }
    let full = root.join(&clean);
    // Follow symlinks on the existing part of the path.
    let mut probe = full.clone();
    loop {
        if probe.exists() {
            let real = canonical(&probe)?;
            if !real.starts_with(root) {
                return Err(format!("Path is outside the project: {rel}"));
            }
            break;
        }
        if !probe.pop() {
            break;
        }
    }
    Ok(full)
}

fn rel_string(root: &Path, p: &Path) -> String {
    p.strip_prefix(root)
        .unwrap_or(p)
        .components()
        .map(|c| c.as_os_str().to_string_lossy().to_string())
        .collect::<Vec<_>>()
        .join("/")
}

fn list_dir(root: &Path, dir: &Path, depth: usize) -> Vec<FileEntry> {
    let mut out = Vec::new();
    if depth > 12 {
        return out;
    }
    let Ok(rd) = fs::read_dir(dir) else { return out };
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if IGNORED.contains(&name.as_str()) {
            continue;
        }
        let path = entry.path();
        let Ok(ft) = entry.file_type() else { continue };
        if ft.is_symlink() {
            continue;
        }
        let is_dir = ft.is_dir();
        out.push(FileEntry {
            children: if is_dir { list_dir(root, &path, depth + 1) } else { Vec::new() },
            path: rel_string(root, &path),
            name,
            is_dir,
        });
    }
    out.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then(a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    out
}

// ── Recent projects ─────────────────────────────────────────────────────────

fn recent_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("recent.json"))
}

fn read_recent(app: &AppHandle) -> Vec<ProjectInfo> {
    recent_file(app)
        .ok()
        .and_then(|f| fs::read_to_string(f).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn write_recent(app: &AppHandle, list: &[ProjectInfo]) -> Result<(), String> {
    let f = recent_file(app)?;
    fs::write(f, serde_json::to_string_pretty(list).unwrap()).map_err(|e| e.to_string())
}

fn push_recent(app: &AppHandle, info: &ProjectInfo) {
    let mut list = read_recent(app);
    list.retain(|p| p.path != info.path);
    list.insert(0, info.clone());
    list.truncate(12);
    let _ = write_recent(app, &list);
}

// ── Commands ────────────────────────────────────────────────────────────────

fn open_root(app: &AppHandle, state: &ProjectState, path: &Path) -> Result<ProjectInfo, String> {
    let root = canonical(path)?;
    if !root.is_dir() {
        return Err(format!("Not a folder: {}", display_path(&root)));
    }
    let info = ProjectInfo {
        name: root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
        path: display_path(&root),
    };
    *state.root.lock().unwrap() = Some(root);
    push_recent(app, &info);
    Ok(info)
}

#[tauri::command]
pub fn project_open(app: AppHandle, state: State<ProjectState>, path: String) -> Result<ProjectInfo, String> {
    open_root(&app, &state, Path::new(&path))
}

/// Vi's default app icon and splash logo, shipped in every new project's assets/ (sources in brand/).
const DEFAULT_ASSETS: &[(&str, &[u8])] = &[
    ("icon.png", include_bytes!("../../../brand/app-assets/icon.png")),
    ("splash.png", include_bytes!("../../../brand/app-assets/splash-icon.png")),
];

/// The template a new project starts from unless another is picked.
const DEFAULT_TEMPLATE: &str = "blank";

/// The project templates (`templates/<id>/`, bundled with Studio, or the repo's folder in dev).
fn templates_dir(app: &AppHandle) -> Result<PathBuf, String> {
    crate::preview::find_asset_dir(app, "VI_TEMPLATES", "templates", "../../templates")
        .ok_or_else(|| "The project templates were not found (templates/).".to_string())
}

/// `{{app_name}}` in a template's .vi files becomes the project name (it sits inside a Vi string).
fn fill_template(source: &str, name: &str) -> String {
    let app_name = name.replace('\\', "").replace('"', "'").replace('{', "(").replace('}', ")");
    source.replace("{{app_name}}", &app_name)
}

/// Copy template `src` into `dest` (which may already hold other files): folders are created,
/// `.vi` files get the project name filled in, and files that already exist are left alone.
fn copy_template(src: &Path, dest: &Path, name: &str) -> Result<(), String> {
    fs::create_dir_all(dest).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(src).map_err(|e| format!("{}: {e}", src.display()))?.flatten() {
        let from = entry.path();
        let to = dest.join(entry.file_name());
        if from.is_dir() {
            copy_template(&from, &to, name)?;
        } else if !to.exists() {
            if from.extension().is_some_and(|x| x == "vi") {
                let text = fs::read_to_string(&from).map_err(|e| format!("{}: {e}", from.display()))?;
                fs::write(&to, fill_template(&text, name)).map_err(|e| e.to_string())?;
            } else {
                fs::copy(&from, &to).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

/// The folders of a template that make up a project.
const TEMPLATE_PARTS: [&str; 2] = ["src", "assets"];

/// Write a new project into `dir`: the template's files (src/main.vi, src/config.vi, …), the default
/// icon and splash logo, `.gitignore` and `README.md`. Never overwrites a file.
fn write_project(templates: &Path, dir: &Path, name: &str, template: Option<&str>) -> Result<(), String> {
    let id = template.filter(|t| !t.is_empty()).unwrap_or(DEFAULT_TEMPLATE);
    let src = templates.join(id);
    if !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') || !src.join("src").join("main.vi").is_file() {
        return Err(format!("Unknown template: {id}"));
    }
    // Only a template's src/ and assets/ are copied. Installing over an older version can leave its
    // files beside them (an old main.vi and config.vi at the template's top level, in the 2026 style),
    // and those must never reach a new project.
    for part in TEMPLATE_PARTS {
        if src.join(part).is_dir() {
            copy_template(&src.join(part), &dir.join(part), name)?;
        }
    }
    fs::create_dir_all(dir.join("assets")).map_err(|e| e.to_string())?;
    for (file, bytes) in DEFAULT_ASSETS {
        let p = dir.join("assets").join(file);
        if !p.exists() {
            fs::write(p, bytes).map_err(|e| e.to_string())?;
        }
    }
    let keep = |p: PathBuf, c: String| if p.exists() { Ok(()) } else { fs::write(p, c).map_err(|e| e.to_string()) };
    keep(dir.join(".gitignore"), ".vi/\n".into())?;
    keep(
        dir.join("README.md"),
        format!("# {name}\n\nA Vi app. Open this folder in Vi Studio: the app starts in src/main.vi and its settings are in src/config.vi.\nThe phone preview updates as you type.\n"),
    )
}

/// True when `dir` (or a folder inside it, apart from .vi/, node_modules/, …) holds a `.vi` file.
fn has_vi_files(dir: &Path, depth: usize) -> bool {
    if depth > 12 {
        return false;
    }
    let Ok(rd) = fs::read_dir(dir) else { return false };
    rd.flatten().any(|e| {
        let name = e.file_name().to_string_lossy().to_string();
        if IGNORED.contains(&name.as_str()) {
            return false;
        }
        match e.file_type() {
            Ok(ft) if ft.is_dir() => has_vi_files(&e.path(), depth + 1),
            Ok(ft) if ft.is_file() => name.to_lowercase().ends_with(".vi"),
            _ => false,
        }
    })
}

/// Create <parent>/<name>/ from a template (src/main.vi, src/config.vi, …, assets/, .gitignore, README.md), then open it.
#[tauri::command]
pub fn project_create(app: AppHandle, state: State<ProjectState>, parent: String, name: String, template: Option<String>) -> Result<ProjectInfo, String> {
    let name = name.trim();
    if name.is_empty() || name.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|']) || name == "." || name == ".." {
        return Err("Pick a project name without / \\ : * ? \" < > |".into());
    }
    let dir = Path::new(&parent).join(name);
    if dir.exists() {
        return Err(format!("{} already exists", dir.display()));
    }
    let templates = templates_dir(&app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    write_project(&templates, &dir, name, template.as_deref())?;
    open_root(&app, &state, &dir)
}

/// Turn the open folder into a Vi project from a template (blank by default). Refuses when the
/// folder already has .vi files, so nothing of the person's is ever overwritten.
#[tauri::command]
pub fn project_init(app: AppHandle, state: State<ProjectState>, template: Option<String>) -> Result<ProjectInfo, String> {
    let root = current_root(&state)?;
    if has_vi_files(&root, 0) {
        return Err("This folder already has .vi files, so it is a Vi project already. Open src/main.vi (or main.vi) to start.".into());
    }
    let name = root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "My app".into());
    write_project(&templates_dir(&app)?, &root, &name, template.as_deref())?;
    Ok(ProjectInfo { name, path: display_path(&root) })
}

#[tauri::command]
pub fn project_close(state: State<ProjectState>) {
    *state.root.lock().unwrap() = None;
}

#[tauri::command]
pub fn recent_list(app: AppHandle) -> Vec<ProjectInfo> {
    read_recent(&app).into_iter().filter(|p| Path::new(&p.path).is_dir()).collect()
}

#[tauri::command]
pub fn recent_remove(app: AppHandle, path: String) -> Result<(), String> {
    let mut list = read_recent(&app);
    list.retain(|p| p.path != path);
    write_recent(&app, &list)
}

#[tauri::command]
pub fn fs_list(state: State<ProjectState>) -> Result<Vec<FileEntry>, String> {
    let root = current_root(&state)?;
    Ok(list_dir(&root, &root, 0))
}

#[tauri::command]
pub fn fs_read(state: State<ProjectState>, path: String) -> Result<String, String> {
    let root = current_root(&state)?;
    let p = resolve_inside(&root, &path)?;
    fs::read_to_string(&p).map_err(|e| format!("{path}: {e}"))
}

#[tauri::command]
pub fn fs_write(state: State<ProjectState>, path: String, content: String) -> Result<(), String> {
    let root = current_root(&state)?;
    let p = resolve_inside(&root, &path)?;
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&p, content).map_err(|e| format!("{path}: {e}"))
}

#[tauri::command]
pub fn fs_create(state: State<ProjectState>, path: String, is_dir: bool) -> Result<(), String> {
    let root = current_root(&state)?;
    let p = resolve_inside(&root, &path)?;
    if p.exists() {
        return Err(format!("{path} already exists"));
    }
    if is_dir {
        fs::create_dir_all(&p).map_err(|e| e.to_string())
    } else {
        if let Some(parent) = p.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&p, "").map_err(|e| e.to_string())
    }
}

#[tauri::command]
pub fn fs_rename(state: State<ProjectState>, from: String, to: String) -> Result<(), String> {
    let root = current_root(&state)?;
    let a = resolve_inside(&root, &from)?;
    let b = resolve_inside(&root, &to)?;
    if b.exists() {
        return Err(format!("{to} already exists"));
    }
    fs::rename(&a, &b).map_err(|e| e.to_string())
}

/// Move to the Recycle Bin / Trash.
#[tauri::command]
pub fn fs_delete(state: State<ProjectState>, path: String) -> Result<(), String> {
    let root = current_root(&state)?;
    let p = resolve_inside(&root, &path)?;
    if p == root {
        return Err("Refusing to delete the project folder".into());
    }
    trash::delete(&p).map_err(|e| format!("Could not move {path} to the trash: {e}"))
}

#[derive(Serialize)]
pub struct SearchHit {
    pub path: String,
    pub line: usize,
    /// 1-based column of the match start (in characters).
    pub col: usize,
    pub len: usize,
    pub text: String,
}

fn collect_files(dir: &Path, out: &mut Vec<PathBuf>, depth: usize) {
    if depth > 12 {
        return;
    }
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if IGNORED.contains(&name.as_str()) {
            continue;
        }
        let Ok(ft) = e.file_type() else { continue };
        if ft.is_dir() {
            collect_files(&e.path(), out, depth + 1);
        } else if ft.is_file() {
            out.push(e.path());
        }
    }
}

/// Plain-text search across the project's text files (max 2000 hits).
#[tauri::command]
pub fn fs_search(state: State<ProjectState>, query: String, case_sensitive: bool, whole_word: bool) -> Result<Vec<SearchHit>, String> {
    let root = current_root(&state)?;
    if query.is_empty() {
        return Ok(vec![]);
    }
    let mut files = Vec::new();
    collect_files(&root, &mut files, 0);
    let needle = if case_sensitive { query.clone() } else { query.to_lowercase() };
    let is_word = |c: char| c.is_alphanumeric() || c == '_';
    let mut hits = Vec::new();
    for f in files {
        if fs::metadata(&f).map(|m| m.len() > 2_000_000).unwrap_or(true) {
            continue;
        }
        let Ok(text) = fs::read_to_string(&f) else { continue };
        for (i, line) in text.lines().enumerate() {
            let hay = if case_sensitive { line.to_string() } else { line.to_lowercase() };
            let mut start = 0;
            while let Some(pos) = hay[start..].find(&needle) {
                let at = start + pos;
                let end = at + needle.len();
                let ok = !whole_word
                    || (!hay[..at].chars().next_back().is_some_and(is_word) && !hay[end..].chars().next().is_some_and(is_word));
                if ok {
                    hits.push(SearchHit {
                        path: rel_string(&root, &f),
                        line: i + 1,
                        col: hay[..at].chars().count() + 1,
                        len: needle.chars().count(),
                        text: line.chars().take(400).collect(),
                    });
                    if hits.len() >= 2000 {
                        return Ok(hits);
                    }
                }
                start = end.max(at + 1);
                while start < hay.len() && !hay.is_char_boundary(start) {
                    start += 1;
                }
            }
        }
    }
    Ok(hits)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn repo_templates() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../templates")
    }

    fn scratch(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("vi-template-test-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn every_template_has_main_and_config_with_the_name_placeholder() {
        for id in ["blank", "counter", "todo", "tictactoe", "comet"] {
            let dir = repo_templates().join(id);
            let src = dir.join("src");
            assert!(src.join("main.vi").is_file(), "{id}/src/main.vi");
            let config = fs::read_to_string(src.join("config.vi")).unwrap_or_else(|_| panic!("{id}/src/config.vi"));
            assert!(config.contains("name: \"{{app_name}}\""), "{id}/src/config.vi names the app");
            assert!(!dir.join("main.vi").exists(), "{id}: no main.vi outside src/");
        }
    }

    #[test]
    fn new_projects_are_written_from_a_template() {
        let dir = scratch("create");
        write_project(&repo_templates(), &dir, "My \"Shop\"", Some("todo")).unwrap();
        let config = fs::read_to_string(dir.join("src").join("config.vi")).unwrap();
        assert!(config.contains("name: \"My 'Shop'\""), "{config}");
        assert!(!config.contains("{{app_name}}"));
        assert!(dir.join("src").join("main.vi").is_file());
        assert!(dir.join("src").join("components").join("task_row.vi").is_file());
        assert!(dir.join("assets").join("icon.png").is_file());
        assert!(dir.join("assets").join("splash.png").is_file());
        assert_eq!(fs::read_to_string(dir.join(".gitignore")).unwrap(), ".vi/\n");
        assert!(dir.join("README.md").is_file());
        assert!(has_vi_files(&dir, 0));
        // the default is the blank template; unknown or odd ids are refused
        let blank = scratch("blank");
        write_project(&repo_templates(), &blank, "x", None).unwrap();
        assert!(blank.join("src").join("config.vi").is_file());
        assert!(write_project(&repo_templates(), &blank, "x", Some("nope")).is_err());
        assert!(write_project(&repo_templates(), &blank, "x", Some("../counter")).is_err());
        let _ = fs::remove_dir_all(&dir);
        let _ = fs::remove_dir_all(&blank);
    }

    #[test]
    fn leftovers_of_an_older_install_stay_out_of_new_projects() {
        // An older installer put main.vi and config.vi at the template's top level; installing a
        // newer version over it leaves them there.
        let templates = scratch("stale-templates");
        copy_template(&repo_templates().join("blank"), &templates.join("blank"), "{{app_name}}").unwrap();
        fs::write(templates.join("blank").join("config.vi"), "config:\n  icon: \\assets\\icon.png\n").unwrap();
        fs::write(templates.join("blank").join("main.vi"), "main home:\n  text: \"old\"\n").unwrap();
        let dir = scratch("stale-project");
        write_project(&templates, &dir, "x", None).unwrap();
        assert!(!dir.join("config.vi").exists());
        assert!(!dir.join("main.vi").exists());
        assert!(fs::read_to_string(dir.join("src").join("config.vi")).unwrap().contains("@icon.png"));
        let _ = fs::remove_dir_all(&templates);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn init_keeps_files_that_are_already_there() {
        let dir = scratch("init");
        fs::write(dir.join("README.md"), "mine").unwrap();
        fs::create_dir_all(dir.join(".vi")).unwrap();
        fs::write(dir.join(".vi").join("old.vi"), "x").unwrap(); // inside an ignored folder: not a project yet
        assert!(!has_vi_files(&dir, 0));
        write_project(&repo_templates(), &dir, "Folder", None).unwrap();
        assert_eq!(fs::read_to_string(dir.join("README.md")).unwrap(), "mine");
        assert!(fs::read_to_string(dir.join("src").join("config.vi")).unwrap().contains("name: \"Folder\""));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn rejects_escapes() {
        let root = std::env::temp_dir();
        let root = canonical(&root).unwrap();
        assert!(resolve_inside(&root, "../x").is_err());
        assert!(resolve_inside(&root, "a/../../x").is_err());
        assert!(resolve_inside(&root, "C:/Windows").is_err());
        assert!(resolve_inside(&root, "/etc/passwd").is_err());
        assert!(resolve_inside(&root, "sub/main.vi").is_ok());
    }
}
