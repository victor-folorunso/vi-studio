//! Local AI: hardware check, downloads (runtime + models), and the llama.cpp `llama-server` sidecar.
//!
//! Everything lives in the app data folder (`<app data>/ai/{bin,models}`), never in a project.
//! Vi Studio is only a link relay: models come from Hugging Face, the runtime from llama.cpp's
//! GitHub releases. Downloads use the system `curl` (Windows 10+, macOS, Linux), resume after a
//! break, and report progress as `ai://download` events.
//!
//! The server listens on 127.0.0.1 only, on a random port, with a per-session API key, and is
//! killed with its process tree when Studio exits. The agent never gets a shell: its tools are
//! Studio's own project-scoped file commands (see `project::resolve_inside`).

use crate::project::display_path;
use serde::Serialize;
use std::collections::hash_map::RandomState;
use std::collections::HashMap;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn quiet(mut c: Command) -> Command {
    #[cfg(windows)]
    c.creation_flags(CREATE_NO_WINDOW);
    c.stdin(Stdio::null());
    c
}

struct Server {
    child: Child,
    info: ServerInfo,
}

#[derive(Serialize, Clone)]
pub struct ServerInfo {
    port: u16,
    key: String,
    model: String,
    ctx: u32,
}

#[derive(Default)]
pub struct AiState {
    server: Mutex<Option<Server>>,
    downloads: Arc<Mutex<HashMap<String, u32>>>,
}

impl AiState {
    pub fn stop_all(&self) {
        if let Some(mut s) = self.server.lock().unwrap().take() {
            crate::preview::kill_tree(s.child.id());
            let _ = s.child.kill();
        }
        for (_, pid) in self.downloads.lock().unwrap().drain() {
            crate::preview::kill_tree(pid);
        }
    }
}

fn ai_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().app_data_dir().map_err(|e| e.to_string())?.join("ai");
    fs::create_dir_all(d.join("models")).map_err(|e| e.to_string())?;
    fs::create_dir_all(d.join("bin")).map_err(|e| e.to_string())?;
    Ok(d)
}

/// A file name or `models/x.gguf`-style path inside the AI folder (no escapes).
fn inside(dir: &Path, rel: &str) -> Result<PathBuf, String> {
    let mut out = dir.to_path_buf();
    for part in rel.split(['/', '\\']) {
        if part.is_empty() || part == "." {
            continue;
        }
        if part == ".." || part.contains(':') {
            return Err(format!("Path not allowed: {rel}"));
        }
        out.push(part);
    }
    Ok(out)
}

fn random_key() -> String {
    let mut s = String::new();
    for i in 0..2u64 {
        let mut h = RandomState::new().build_hasher();
        h.write_u64(i ^ std::process::id() as u64);
        h.write_u128(Instant::now().elapsed().as_nanos());
        s.push_str(&format!("{:016x}", h.finish()));
    }
    s
}

// ── Hardware ────────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct Gpu {
    name: String,
    vendor: String,
    vram_gb: f64,
}

#[derive(Serialize)]
pub struct Hardware {
    os: String,
    arch: String,
    ram_gb: f64,
    free_disk_gb: f64,
    gpus: Vec<Gpu>,
    ai_dir: String,
}

const GB: f64 = 1024.0 * 1024.0 * 1024.0;

fn vendor_of(name: &str) -> String {
    let n = name.to_lowercase();
    if n.contains("nvidia") || n.contains("geforce") || n.contains("rtx") || n.contains("quadro") {
        "nvidia"
    } else if n.contains("amd") || n.contains("radeon") {
        "amd"
    } else if n.contains("intel") || n.contains("arc") {
        "intel"
    } else if n.contains("apple") {
        "apple"
    } else {
        "other"
    }
    .into()
}

fn detect_gpus(ram_gb: f64) -> Vec<Gpu> {
    let mut gpus = Vec::new();
    // NVIDIA: exact VRAM from nvidia-smi (Windows and Linux).
    if let Ok(out) = quiet(Command::new("nvidia-smi")).args(["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"]).output() {
        if out.status.success() {
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                let mut it = line.rsplitn(2, ',');
                let mb: f64 = it.next().unwrap_or("0").trim().parse().unwrap_or(0.0);
                let name = it.next().unwrap_or("NVIDIA GPU").trim().to_string();
                gpus.push(Gpu { vendor: "nvidia".into(), name, vram_gb: mb / 1024.0 });
            }
        }
    }
    #[cfg(windows)]
    {
        // Other GPUs: the display driver's 64-bit memory size from the registry (WMI caps at 4 GB).
        let ps = r#"Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0*' -ErrorAction SilentlyContinue | ForEach-Object { "$($_.DriverDesc)|$($_.'HardwareInformation.qwMemorySize')" }"#;
        if let Ok(out) = quiet(Command::new("powershell")).args(["-NoProfile", "-Command", ps]).output() {
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                let mut it = line.splitn(2, '|');
                let name = it.next().unwrap_or("").trim().to_string();
                let bytes: f64 = it.next().unwrap_or("").trim().parse().unwrap_or(0.0);
                let vendor = vendor_of(&name);
                if name.is_empty() || vendor == "nvidia" && gpus.iter().any(|g| g.vendor == "nvidia") {
                    continue;
                }
                if bytes > 0.0 && !gpus.iter().any(|g| g.name == name) {
                    gpus.push(Gpu { vendor, name, vram_gb: bytes / GB });
                }
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        if cfg!(target_arch = "aarch64") {
            // Unified memory: Metal can use about three quarters of it.
            gpus.push(Gpu { vendor: "apple".into(), name: "Apple GPU (shared memory)".into(), vram_gb: ram_gb * 0.75 });
        }
    }
    let _ = ram_gb;
    gpus
}

#[tauri::command]
pub async fn ai_hardware(app: AppHandle) -> Result<Hardware, String> {
    let dir = ai_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let ram_gb = sysinfo::System::new()
            .map(|mut sys| {
                sys.refresh_memory();
                sys.total_memory() as f64 / GB
            })
            .unwrap_or(0.0);
        let free = sysinfo::Disks::new_with_refreshed_list()
            .ok()
            .and_then(|disks| {
                (&disks).into_iter()
                    .filter(|d| dir.starts_with(d.mount_point()))
                    .max_by_key(|d| d.mount_point().as_os_str().len())
                    .map(|d| d.available_space() as f64 / GB)
            })
            .unwrap_or(0.0);
        Hardware {
            os: std::env::consts::OS.into(),
            arch: std::env::consts::ARCH.into(),
            ram_gb,
            free_disk_gb: free,
            gpus: detect_gpus(ram_gb),
            ai_dir: display_path(&dir),
        }
    })
    .await
    .map_err(|e| e.to_string())
}

// ── Remote lookups (Hugging Face model files, llama.cpp releases) ───────────

fn curl_get(url: &str) -> Result<String, String> {
    let out = quiet(Command::new("curl"))
        .args(["-sL", "--fail", "--max-time", "30", "-H", "Accept: application/json", url])
        .output()
        .map_err(|e| format!("curl isn't available: {e}"))?;
    if !out.status.success() {
        return Err(format!("Couldn't reach {url} (curl exit {}).", out.status.code().unwrap_or(-1)));
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

#[derive(Serialize)]
pub struct RemoteFile {
    path: String,
    size: u64,
    url: String,
}

/// GGUF files in a Hugging Face repo, with sizes.
#[tauri::command]
pub async fn ai_hf_files(repo: String) -> Result<Vec<RemoteFile>, String> {
    if !repo.chars().all(|c| c.is_ascii_alphanumeric() || "-_./".contains(c)) || repo.contains("..") {
        return Err("Bad repository name".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let body = curl_get(&format!("https://huggingface.co/api/models/{repo}/tree/main?recursive=true"))?;
        let v: serde_json::Value = serde_json::from_str(&body).map_err(|e| e.to_string())?;
        Ok(v.as_array()
            .map(|a| {
                a.iter()
                    .filter(|f| f["type"] == "file" && f["path"].as_str().is_some_and(|p| p.ends_with(".gguf")))
                    .map(|f| {
                        let path = f["path"].as_str().unwrap_or("").to_string();
                        let size = f["lfs"]["size"].as_u64().or(f["size"].as_u64()).unwrap_or(0);
                        RemoteFile { url: format!("https://huggingface.co/{repo}/resolve/main/{path}"), path, size }
                    })
                    .collect()
            })
            .unwrap_or_default())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
pub struct Release {
    tag: String,
    assets: Vec<RemoteFile>,
}

/// The newest llama.cpp build that has ready-made binaries, and its downloads.
/// (Versioned releases like v1.1.0 are source-only; binaries ship with the daily bNNNNN builds.)
#[tauri::command]
pub async fn ai_runtime_release() -> Result<Release, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let body = curl_get("https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=15")?;
        let list: serde_json::Value = serde_json::from_str(&body).map_err(|e| e.to_string())?;
        let has_bins = |r: &serde_json::Value| {
            r["assets"].as_array().is_some_and(|a| a.iter().any(|x| x["name"].as_str().is_some_and(|n| n.starts_with("llama-") && n.contains("-bin-"))))
        };
        let v = list
            .as_array()
            .and_then(|a| a.iter().find(|r| has_bins(r)))
            .cloned()
            .ok_or("No llama.cpp build with downloads was found.")?;
        let assets = v["assets"]
            .as_array()
            .map(|a| {
                a.iter()
                    .map(|x| RemoteFile {
                        path: x["name"].as_str().unwrap_or("").into(),
                        size: x["size"].as_u64().unwrap_or(0),
                        url: x["browser_download_url"].as_str().unwrap_or("").into(),
                    })
                    .collect()
            })
            .unwrap_or_default();
        Ok(Release { tag: v["tag_name"].as_str().unwrap_or("").into(), assets })
    })
    .await
    .map_err(|e| e.to_string())?
}

// ── Downloads ───────────────────────────────────────────────────────────────

#[derive(Serialize, Clone)]
struct Progress {
    id: String,
    done: u64,
    total: u64,
    /// running | done | error | cancelled
    state: String,
    error: Option<String>,
}

/// Download `url` to `<ai dir>/<dest>` (resumable). Progress arrives as `ai://download` events.
#[tauri::command]
pub fn ai_download(app: AppHandle, state: State<AiState>, id: String, url: String, dest: String, total: u64) -> Result<(), String> {
    if !(url.starts_with("https://huggingface.co/") || url.starts_with("https://github.com/")) {
        return Err("Downloads come only from Hugging Face and GitHub.".into());
    }
    let dir = ai_dir(&app)?;
    let file = inside(&dir, &dest)?;
    if let Some(p) = file.parent() {
        fs::create_dir_all(p).map_err(|e| e.to_string())?;
    }
    if file.is_file() && (total == 0 || fs::metadata(&file).map(|m| m.len()).unwrap_or(0) == total) {
        let _ = app.emit("ai://download", Progress { id, done: total, total, state: "done".into(), error: None });
        return Ok(());
    }
    let part = file.with_extension(format!("{}.part", file.extension().and_then(|e| e.to_str()).unwrap_or("")));
    let mut child = quiet(Command::new("curl"))
        .args(["-L", "--fail", "--retry", "5", "--retry-delay", "2", "-s", "-S", "-C", "-", "-o"])
        .arg(&part)
        .arg(&url)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("curl isn't available: {e}"))?;
    let pid = child.id();
    let downloads = state.downloads.clone();
    downloads.lock().unwrap().insert(id.clone(), pid);
    thread::spawn(move || {
        let size = |p: &Path| fs::metadata(p).map(|m| m.len()).unwrap_or(0);
        let status = loop {
            match child.try_wait() {
                Ok(Some(s)) => break Some(s),
                Ok(None) => {
                    let _ = app.emit("ai://download", Progress { id: id.clone(), done: size(&part), total, state: "running".into(), error: None });
                    thread::sleep(Duration::from_millis(500));
                }
                Err(_) => break None,
            }
        };
        let cancelled = downloads.lock().unwrap().remove(&id).is_none();
        let ok = status.is_some_and(|s| s.success());
        let p = if cancelled {
            Progress { id, done: size(&part), total, state: "cancelled".into(), error: None }
        } else if ok && fs::rename(&part, &file).is_ok() {
            Progress { id, done: size(&file), total, state: "done".into(), error: None }
        } else {
            let mut err = String::new();
            if let Some(mut e) = child.stderr.take() {
                let _ = e.read_to_string(&mut err);
            }
            let msg = err.trim().lines().last().unwrap_or("The download stopped.").to_string();
            Progress { id, done: size(&part), total, state: "error".into(), error: Some(msg) }
        };
        let _ = app.emit("ai://download", p);
    });
    Ok(())
}

/// Stop a download (the partial file stays, so it can resume).
#[tauri::command]
pub fn ai_cancel(state: State<AiState>, id: String) {
    if let Some(pid) = state.downloads.lock().unwrap().remove(&id) {
        crate::preview::kill_tree(pid);
    }
}

// ── Installed things ────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct LocalFile {
    file: String,
    size: u64,
}

#[derive(Serialize)]
pub struct AiStatus {
    /// `<tag> <backend>` of the installed llama-server, or null.
    runtime: Option<String>,
    models: Vec<LocalFile>,
    server: Option<ServerInfo>,
}

fn find_server(dir: &Path) -> Option<PathBuf> {
    let name = if cfg!(windows) { "llama-server.exe" } else { "llama-server" };
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        for e in fs::read_dir(&d).ok()?.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
            } else if p.file_name().is_some_and(|n| n == name) {
                return Some(p);
            }
        }
    }
    None
}

fn current_runtime(dir: &Path) -> Option<(String, PathBuf)> {
    let label = fs::read_to_string(dir.join("bin").join("current.txt")).ok()?;
    let label = label.trim().to_string();
    let folder = label.split_whitespace().last()?.to_string();
    find_server(&dir.join("bin").join(folder)).map(|exe| (label, exe))
}

#[tauri::command]
pub fn ai_status(app: AppHandle, state: State<AiState>) -> Result<AiStatus, String> {
    let dir = ai_dir(&app)?;
    let mut models: Vec<LocalFile> = fs::read_dir(dir.join("models"))
        .map(|rd| {
            rd.flatten()
                .filter(|e| e.path().extension().is_some_and(|x| x == "gguf"))
                .map(|e| LocalFile { file: e.file_name().to_string_lossy().into(), size: e.metadata().map(|m| m.len()).unwrap_or(0) })
                .collect()
        })
        .unwrap_or_default();
    models.sort_by(|a, b| a.file.cmp(&b.file));
    let mut guard = state.server.lock().unwrap();
    if let Some(s) = guard.as_mut() {
        if !matches!(s.child.try_wait(), Ok(None)) {
            *guard = None; // it exited
        }
    }
    Ok(AiStatus { runtime: current_runtime(&dir).map(|r| r.0), models, server: guard.as_ref().map(|s| s.info.clone()) })
}

/// Unpack a downloaded runtime archive (`bin/<file>`) into `bin/<backend>/` and make it current.
#[tauri::command]
pub async fn ai_install_runtime(app: AppHandle, archive: String, backend: String, tag: String) -> Result<String, String> {
    if !backend.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.') {
        return Err("Bad backend name".into());
    }
    let dir = ai_dir(&app)?;
    let zip = inside(&dir.join("bin"), &archive)?;
    let target = dir.join("bin").join(&backend);
    tauri::async_runtime::spawn_blocking(move || {
        let _ = fs::remove_dir_all(&target);
        fs::create_dir_all(&target).map_err(|e| e.to_string())?;
        let linux_zip = cfg!(target_os = "linux") && archive.ends_with(".zip");
        let st = if linux_zip {
            quiet(Command::new("unzip")).arg("-oq").arg(&zip).arg("-d").arg(&target).status()
        } else {
            quiet(Command::new("tar")).arg("-xf").arg(&zip).arg("-C").arg(&target).status()
        }
        .map_err(|e| e.to_string())?;
        if !st.success() {
            return Err("Couldn't unpack the runtime.".into());
        }
        #[allow(unused_variables)]
        let exe = find_server(&target).ok_or("llama-server wasn't in that download.")?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&exe, fs::Permissions::from_mode(0o755));
        }
        let _ = fs::remove_file(&zip);
        let label = format!("{tag} {backend}");
        fs::write(dir.join("bin").join("current.txt"), &label).map_err(|e| e.to_string())?;
        Ok(label)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn ai_delete_model(app: AppHandle, state: State<AiState>, file: String) -> Result<(), String> {
    let dir = ai_dir(&app)?;
    let p = inside(&dir.join("models"), &file)?;
    if state.server.lock().unwrap().as_ref().is_some_and(|s| s.info.model == file) {
        return Err("Stop the assistant before deleting the model it is using.".into());
    }
    fs::remove_file(&p).map_err(|e| e.to_string())?;
    let _ = fs::remove_file(p.with_extension("gguf.part"));
    Ok(())
}

// ── The server ──────────────────────────────────────────────────────────────

fn http_status(port: u16, path: &str) -> Option<u16> {
    let mut s = TcpStream::connect_timeout(&([127, 0, 0, 1], port).into(), Duration::from_millis(500)).ok()?;
    s.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    write!(s, "GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n").ok()?;
    let mut buf = [0u8; 64];
    let n = s.read(&mut buf).ok()?;
    String::from_utf8_lossy(&buf[..n]).split_whitespace().nth(1)?.parse().ok()
}

/// Start llama-server with a downloaded model. `gpu_layers` -1 = all; `cpu_moe` keeps MoE experts in RAM.
#[tauri::command]
pub async fn ai_start(app: AppHandle, model: String, ctx: u32, gpu_layers: i32, cpu_moe: bool) -> Result<ServerInfo, String> {
    let dir = ai_dir(&app)?;
    let model_path = inside(&dir.join("models"), &model)?;
    if !model_path.is_file() {
        return Err("That model isn't downloaded.".into());
    }
    let (_, exe) = current_runtime(&dir).ok_or("The AI runtime isn't installed yet.")?;
    {
        let state = app.state::<AiState>();
        let mut g = state.server.lock().unwrap();
        if let Some(mut s) = g.take() {
            crate::preview::kill_tree(s.child.id());
            let _ = s.child.kill();
        }
    }
    let port = TcpListener::bind("127.0.0.1:0").and_then(|l| l.local_addr()).map_err(|e| e.to_string())?.port();
    let key = random_key();
    let log = fs::File::create(dir.join("server.log")).map_err(|e| e.to_string())?;
    let log2 = log.try_clone().map_err(|e| e.to_string())?;
    let ngl = if gpu_layers < 0 { "999".to_string() } else { gpu_layers.to_string() };
    let ctx = ctx.max(8192);
    let mut cmd = quiet(Command::new(&exe));
    cmd.current_dir(exe.parent().unwrap_or(&dir))
        .arg("-m")
        .arg(&model_path)
        .args(["--host", "127.0.0.1", "--port", &port.to_string(), "--api-key", &key])
        .args(["--jinja", "-c", &ctx.to_string(), "-ngl", &ngl])
        .args(["--cache-type-k", "q8_0", "--cache-type-v", "q8_0", "--cache-reuse", "256", "--parallel", "1"])
        .stdout(log)
        .stderr(log2);
    if cpu_moe {
        cmd.args(["--n-cpu-moe", "999"]);
    }
    let mut child = cmd.spawn().map_err(|e| format!("Couldn't start llama-server: {e}"))?;
    let info = ServerInfo { port, key, model, ctx };
    // Wait until the model is loaded (big models take a while).
    let started = Instant::now();
    let ready = tauri::async_runtime::spawn_blocking(move || loop {
        if let Ok(Some(st)) = child.try_wait() {
            return Err((child, format!("llama-server stopped (exit {}).", st.code().unwrap_or(-1))));
        }
        if http_status(port, "/health") == Some(200) {
            return Ok(child);
        }
        if started.elapsed() > Duration::from_secs(600) {
            return Err((child, "The model took too long to load.".into()));
        }
        thread::sleep(Duration::from_millis(400));
    })
    .await
    .map_err(|e| e.to_string())?;
    match ready {
        Ok(child) => {
            app.state::<AiState>().server.lock().unwrap().replace(Server { child, info: info.clone() });
            Ok(info)
        }
        Err((mut child, msg)) => {
            crate::preview::kill_tree(child.id());
            let _ = child.kill();
            let tail = fs::read_to_string(dir.join("server.log")).unwrap_or_default();
            let last: Vec<&str> = tail.lines().filter(|l| !l.trim().is_empty()).collect();
            let last = last[last.len().saturating_sub(6)..].join("\n");
            Err(format!("{msg}\n{last}"))
        }
    }
}

#[tauri::command]
pub fn ai_stop(state: State<AiState>) {
    if let Some(mut s) = state.server.lock().unwrap().take() {
        crate::preview::kill_tree(s.child.id());
        let _ = s.child.kill();
    }
}

/// Last lines of the server log (for "why did it stop?").
#[tauri::command]
pub fn ai_server_log(app: AppHandle, lines: usize) -> Result<String, String> {
    let dir = ai_dir(&app)?;
    let text = fs::read_to_string(dir.join("server.log")).unwrap_or_default();
    let all: Vec<&str> = text.lines().collect();
    Ok(all[all.len().saturating_sub(lines.min(400))..].join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ai_paths_stay_inside() {
        let d = Path::new("C:/data/ai");
        assert!(inside(d, "models/x.gguf").is_ok());
        assert!(inside(d, "../x").is_err());
        assert!(inside(d, "models/../../x").is_err());
        assert!(inside(d, "C:/Windows/x").is_err());
    }

    #[test]
    fn keys_are_random() {
        assert_ne!(random_key(), random_key());
        assert_eq!(random_key().len(), 32);
    }
}
