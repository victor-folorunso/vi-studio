//! Live preview engine: one Expo (Metro) dev server per open Vi project.
//!
//!   <project>/.vi/expo/            copy of preview-template/ (first start only)
//!   <project>/.vi/expo/vi/runtime  copy of runtime/src (every start)
//!   npx expo start --port N        child process, logs → `preview://log`
//!
//! Status changes are sent as `preview://status` events (see [`Status`]).

use crate::project::{canonical, require_root, resolve_inside, ProjectState};
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Names skipped when copying the template.
const TEMPLATE_SKIP: &[&str] = &["node_modules", ".expo", ".git", "web-build"];

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// "stopped" | "installing" | "starting" | "running" | "error"
    pub state: String,
    pub web_url: Option<String>,
    pub exp_url: Option<String>,
    pub port: Option<u16>,
    pub tunnel: bool,
    /// Human-readable detail (error text, progress step).
    pub message: Option<String>,
    /// Machine-readable error kind: "node-missing" | "template-missing" | "ngrok-missing" | "install-failed" | "exited"
    pub error_kind: Option<String>,
}

#[derive(Serialize, Clone)]
pub struct LogLine {
    /// "stdout" | "stderr" | "system"
    pub stream: String,
    pub line: String,
}

#[derive(Default)]
struct Inner {
    /// Bumped on every start/stop; worker threads exit when it no longer matches.
    generation: u64,
    /// Running child processes (npm install or expo), killed as a tree on stop.
    pids: Vec<u32>,
    project: Option<PathBuf>,
    tunnel: bool,
    status: Status,
}

#[derive(Default, Clone)]
pub struct PreviewState(Arc<Mutex<Inner>>);

impl PreviewState {
    /// Kill everything and bump the generation. Safe to call any time (also on app exit).
    pub fn stop_all(&self) {
        let pids = {
            let mut g = self.0.lock().unwrap();
            g.generation += 1;
            std::mem::take(&mut g.pids)
        };
        for pid in pids {
            kill_tree(pid);
        }
    }
}

// ── Process helpers ─────────────────────────────────────────────────────────

/// Build a command that runs through the shell (needed for npm/npx .cmd shims on Windows),
/// with no console window.
fn shell(args: &[&str]) -> Command {
    #[cfg(windows)]
    {
        let mut c = Command::new("cmd");
        c.arg("/C").args(args);
        c.creation_flags(CREATE_NO_WINDOW);
        c
    }
    #[cfg(not(windows))]
    {
        let mut c = Command::new(args[0]);
        c.args(&args[1..]);
        c
    }
}

pub fn kill_tree(pid: u32) {
    #[cfg(windows)]
    {
        let _ = Command::new("taskkill")
            .args(["/T", "/F", "/PID", &pid.to_string()])
            .creation_flags(CREATE_NO_WINDOW)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("kill").args(["-TERM", &format!("-{pid}")]).status();
        let _ = Command::new("kill").args(["-TERM", &pid.to_string()]).status();
    }
}

fn tool_version(tool: &str) -> Option<String> {
    let out = shell(&[tool, "--version"]).stdin(Stdio::null()).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let v = String::from_utf8_lossy(&out.stdout).trim().to_string();
    (!v.is_empty()).then_some(v)
}

/// Remove ANSI escape sequences (colours, cursor moves) from a log line.
fn strip_ansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\u{1b}' {
            if chars.peek() == Some(&'[') {
                chars.next();
                for n in chars.by_ref() {
                    if ('@'..='~').contains(&n) {
                        break;
                    }
                }
            } else {
                chars.next();
            }
        } else if c != '\r' {
            out.push(c);
        }
    }
    out
}

fn port_free(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    if TcpStream::connect_timeout(&addr, Duration::from_millis(150)).is_ok() {
        return false;
    }
    TcpListener::bind(("0.0.0.0", port)).is_ok()
}

fn find_free_port(start: u16) -> Option<u16> {
    (start..start + 200).find(|p| port_free(*p))
}

/// Ask Metro whether it's up: GET /status → "packager-status:running".
fn metro_ready(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut s) = TcpStream::connect_timeout(&addr, Duration::from_millis(400)) else { return false };
    let _ = s.set_read_timeout(Some(Duration::from_millis(1500)));
    if s.write_all(b"GET /status HTTP/1.0\r\nHost: localhost\r\n\r\n").is_err() {
        return false;
    }
    let mut buf = String::new();
    let _ = s.read_to_string(&mut buf);
    buf.contains("packager-status:running")
}

fn lan_ip() -> String {
    local_ip_address::local_ip().map(|ip| ip.to_string()).unwrap_or_else(|_| "127.0.0.1".into())
}

fn copy_dir(from: &Path, to: &Path, skip: &[&str]) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().to_string();
        if skip.contains(&name.as_str()) || name.starts_with("dist") {
            continue;
        }
        let src = entry.path();
        let dst = to.join(&name);
        if entry.file_type()?.is_dir() {
            copy_dir(&src, &dst, skip)?;
        } else {
            fs::copy(&src, &dst)?;
        }
    }
    Ok(())
}

/// Locate a folder that ships with Studio: env override, then the bundled resource,
/// then the dev location relative to `studio/src-tauri`.
pub(crate) fn find_asset_dir(app: &AppHandle, env_var: &str, resource: &str, dev_rel: &str) -> Option<PathBuf> {
    if let Ok(v) = std::env::var(env_var) {
        let p = PathBuf::from(v);
        if p.is_dir() {
            return Some(p);
        }
    }
    if let Ok(res) = app.path().resource_dir() {
        let p = res.join(resource);
        if p.is_dir() {
            return Some(p);
        }
    }
    let dev = Path::new(env!("CARGO_MANIFEST_DIR")).join(dev_rel);
    dev.is_dir().then_some(dev)
}

// ── Event helpers ───────────────────────────────────────────────────────────

fn log(app: &AppHandle, stream: &str, line: impl Into<String>) {
    let _ = app.emit("preview://log", LogLine { stream: stream.into(), line: line.into() });
}

/// Update the stored status (only if `gen` is still current) and emit it.
fn set_status(app: &AppHandle, st: &PreviewState, gen: u64, f: impl FnOnce(&mut Status)) -> bool {
    let status = {
        let mut g = st.0.lock().unwrap();
        if g.generation != gen {
            return false;
        }
        f(&mut g.status);
        g.status.tunnel = g.tunnel;
        g.status.clone()
    };
    let _ = app.emit("preview://status", status);
    true
}

fn fail(app: &AppHandle, st: &PreviewState, gen: u64, kind: &str, msg: String) {
    log(app, "system", format!("✖ {msg}"));
    set_status(app, st, gen, |s| {
        *s = Status { state: "error".into(), message: Some(msg), error_kind: Some(kind.into()), ..Default::default() }
    });
}

fn current(st: &PreviewState, gen: u64) -> bool {
    st.0.lock().unwrap().generation == gen
}

/// Spawn a child with piped output; stream every line as a log event.
/// `on_line` sees each cleaned line (used to spot tunnel URLs and errors).
fn spawn_streaming(
    app: &AppHandle,
    st: &PreviewState,
    gen: u64,
    mut cmd: Command,
    on_line: Arc<dyn Fn(&str) + Send + Sync>,
) -> Result<Child, String> {
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    {
        let mut g = st.0.lock().unwrap();
        if g.generation != gen {
            drop(g);
            kill_tree(child.id());
            return Err("cancelled".into());
        }
        g.pids.push(child.id());
    }
    let streams: Vec<(&str, Box<dyn Read + Send>)> = vec![
        ("stdout", Box::new(child.stdout.take().unwrap())),
        ("stderr", Box::new(child.stderr.take().unwrap())),
    ];
    for (name, pipe) in streams {
        let app = app.clone();
        let on_line = on_line.clone();
        thread::spawn(move || {
            for line in BufReader::new(pipe).split(b'\n').map_while(Result::ok) {
                let text = strip_ansi(&String::from_utf8_lossy(&line));
                if text.trim().is_empty() {
                    continue;
                }
                on_line(&text);
                log(&app, name, text);
            }
        });
    }
    Ok(child)
}

fn forget_pid(st: &PreviewState, pid: u32) {
    st.0.lock().unwrap().pids.retain(|p| *p != pid);
}

// ── The start pipeline (runs on a worker thread) ────────────────────────────

fn run_pipeline(app: AppHandle, st: PreviewState, gen: u64, root: PathBuf, tunnel: bool) {
    let starting = |msg: &str| {
        let m = msg.to_string();
        set_status(&app, &st, gen, |s| {
            *s = Status { state: "starting".into(), message: Some(m), ..Default::default() }
        });
    };
    starting("Checking Node.js");

    if tool_version("node").is_none() || tool_version("npx").is_none() {
        // No Node.js on this computer: fetch Studio's own copy once (official LTS from nodejs.org).
        set_status(&app, &st, gen, |s| {
            *s = Status { state: "installing".into(), message: Some("Setting up Node.js for the preview (one time, about 40 MB)…".into()), ..Default::default() }
        });
        log(&app, "system", "Node.js not found: downloading Node.js LTS from nodejs.org into Vi Studio's own folder");
        if let Err(e) = crate::node::download(&app) {
            fail(&app, &st, gen, "node-missing", format!("{e} Vi Studio needs Node.js for the preview. You can also install it yourself from https://nodejs.org (LTS), then restart Vi Studio."));
            return;
        }
        if tool_version("node").is_none() || tool_version("npx").is_none() {
            fail(&app, &st, gen, "node-missing", "Node.js was downloaded but doesn't start. Install it from https://nodejs.org (LTS), then restart Vi Studio.".into());
            return;
        }
        log(&app, "system", "Node.js is ready");
    }

    // 1. Expo project from the template (first time only).
    let expo_dir = root.join(".vi").join("expo");
    let template = find_asset_dir(&app, "VI_PREVIEW_TEMPLATE", "preview-template", "../../preview-template");
    let mut reinstall = false;
    if !expo_dir.join("package.json").is_file() {
        let Some(template) = template else {
            fail(&app, &st, gen, "template-missing", "The Expo preview template was not found (preview-template/).".into());
            return;
        };
        log(&app, "system", format!("Creating preview project from {}", template.display()));
        if let Err(e) = copy_dir(&template, &expo_dir, TEMPLATE_SKIP) {
            fail(&app, &st, gen, "template-missing", format!("Could not copy the preview template: {e}"));
            return;
        }
    } else if let Some(template) = template {
        // 1b. A project made by an older Studio: take the template's newer package list.
        if refresh_packages(&template, &expo_dir) {
            log(&app, "system", "The preview template has new packages; updating this project's preview");
            reinstall = true;
        }
    }

    // 2. Runtime library, refreshed every start.
    match find_asset_dir(&app, "VI_RUNTIME_SRC", "runtime", "../../runtime/src") {
        Some(rt) => {
            let dst = expo_dir.join("vi").join("runtime");
            let _ = fs::remove_dir_all(&dst);
            if let Err(e) = copy_dir(&rt, &dst, &[]) {
                log(&app, "system", format!("⚠ Could not copy the Vi runtime: {e}"));
            }
        }
        None => log(&app, "system", "⚠ Vi runtime (runtime/src) not found; generated code may not run."),
    }
    // 2b. The project's assets/ (icon, splash, images) next to the generated App.tsx.
    if let Err(e) = sync_assets(&root, &expo_dir) {
        log(&app, "system", format!("⚠ Could not copy assets/: {e}"));
    }
    if !current(&st, gen) {
        return;
    }

    // 3. npm install (first time only).
    if reinstall || !expo_dir.join("node_modules").is_dir() {
        let msg = if reinstall { "Updating preview dependencies (this takes a minute)" } else { "Installing preview dependencies (first run only, this takes a minute)" };
        set_status(&app, &st, gen, |s| {
            *s = Status { state: "installing".into(), message: Some(msg.into()), ..Default::default() }
        });
        log(&app, "system", "$ npm install");
        let mut cmd = shell(&["npm", "install", "--no-audit", "--no-fund"]);
        cmd.current_dir(&expo_dir).env("FORCE_COLOR", "0");
        let mut child = match spawn_streaming(&app, &st, gen, cmd, Arc::new(|_| {})) {
            Ok(c) => c,
            Err(e) if e == "cancelled" => return,
            Err(e) => return fail(&app, &st, gen, "install-failed", format!("npm install could not start: {e}")),
        };
        let ok = child.wait().map(|s| s.success()).unwrap_or(false);
        forget_pid(&st, child.id());
        if !current(&st, gen) {
            return;
        }
        if !ok {
            let _ = fs::remove_dir_all(expo_dir.join("node_modules"));
            return fail(&app, &st, gen, "install-failed", "npm install failed. See the Preview log for details.".into());
        }
    }

    // 4. expo start.
    let Some(port) = find_free_port(8081) else {
        return fail(&app, &st, gen, "exited", "No free port found between 8081 and 8281.".into());
    };
    starting("Starting Metro");
    let web_url = format!("http://localhost:{port}");
    let lan_url = format!("exp://{}:{port}", lan_ip());

    let port_s = port.to_string();
    let mut args = vec!["npx", "expo", "start", "--port", port_s.as_str()];
    if tunnel {
        args.push("--tunnel");
    }
    log(&app, "system", format!("$ {}", args.join(" ")));
    let mut cmd = shell(&args);
    cmd.current_dir(&expo_dir)
        .env("BROWSER", "none")
        .env("EXPO_NO_TELEMETRY", "1")
        .env("FORCE_COLOR", "0");
    // CI=1 makes Expo fully non-interactive but also turns OFF Metro's file watcher
    // (no Fast Refresh). Stdin is closed and stdout is a pipe, so Expo already runs
    // non-interactively; set VI_EXPO_CI=1 to force CI mode anyway.
    if std::env::var("VI_EXPO_CI").as_deref() == Ok("1") {
        cmd.env("CI", "1");
    }

    // Watch log lines for a tunnel URL or a missing ngrok.
    let on_line: Arc<dyn Fn(&str) + Send + Sync> = {
        let app = app.clone();
        let st = st.clone();
        Arc::new(move |line: &str| {
            if line.contains("@expo/ngrok") || line.contains("ngrok") && line.to_lowercase().contains("install") {
                fail(&app, &st, gen, "ngrok-missing",
                    "Tunnel mode needs @expo/ngrok. Run `npm install -g @expo/ngrok` (or add it to the preview template), then turn Tunnel on again.".into());
                let pids = std::mem::take(&mut st.0.lock().unwrap().pids);
                pids.into_iter().for_each(kill_tree);
                return;
            }
            if tunnel {
                if let Some(i) = line.find("exp://") {
                    let url: String = line[i..].chars().take_while(|c| !c.is_whitespace()).collect();
                    if !url.contains("localhost") && !url.contains("127.0.0.1") {
                        set_status(&app, &st, gen, |s| s.exp_url = Some(url));
                    }
                }
            }
        })
    };
    let mut child = match spawn_streaming(&app, &st, gen, cmd, on_line) {
        Ok(c) => c,
        Err(e) if e == "cancelled" => return,
        Err(e) => return fail(&app, &st, gen, "exited", format!("Could not start Expo: {e}")),
    };
    let pid = child.id();

    // Readiness poller.
    {
        let app = app.clone();
        let st = st.clone();
        let web_url = web_url.clone();
        let lan_url = lan_url.clone();
        thread::spawn(move || {
            for _ in 0..600 {
                if !current(&st, gen) || !st.0.lock().unwrap().pids.contains(&pid) {
                    return;
                }
                if metro_ready(port) {
                    log(&app, "system", format!("✔ Metro is ready on {web_url}"));
                    set_status(&app, &st, gen, |s| {
                        let exp = if tunnel { s.exp_url.clone() } else { Some(lan_url) };
                        *s = Status { state: "running".into(), web_url: Some(web_url), exp_url: exp, port: Some(port), ..Default::default() };
                    });
                    return;
                }
                thread::sleep(Duration::from_millis(500));
            }
            fail(&app, &st, gen, "exited", "Metro did not become ready within 5 minutes.".into());
        });
    }

    let code = child.wait().ok().and_then(|s| s.code());
    forget_pid(&st, pid);
    let msg = format!("Expo exited{}", code.map(|c| format!(" with code {c}")).unwrap_or_default());
    log(&app, "system", msg.clone());
    // Only report if nobody stopped/restarted us meanwhile, and we didn't already fail.
    let already_error = st.0.lock().unwrap().status.state == "error";
    if !already_error {
        if code == Some(0) {
            set_status(&app, &st, gen, |s| *s = Status { state: "stopped".into(), ..Default::default() });
        } else {
            fail(&app, &st, gen, "exited", format!("{msg}. See the Preview log."));
        }
    }
}

// ── Commands ────────────────────────────────────────────────────────────────

fn start(app: AppHandle, st: &PreviewState, root: PathBuf, tunnel: bool) {
    st.stop_all();
    let gen = {
        let mut g = st.0.lock().unwrap();
        g.project = Some(root.clone());
        g.tunnel = tunnel;
        g.status = Status { state: "starting".into(), ..Default::default() };
        g.generation
    };
    let st = st.clone();
    thread::spawn(move || run_pipeline(app, st, gen, root, tunnel));
}

#[tauri::command]
pub fn preview_start(
    app: AppHandle,
    project: State<ProjectState>,
    preview: State<PreviewState>,
    project_dir: String,
    tunnel: Option<bool>,
) -> Result<(), String> {
    let root = require_root(&project, &project_dir)?;
    let tunnel = tunnel.unwrap_or_else(|| preview.0.lock().unwrap().tunnel);
    start(app, &preview, root, tunnel);
    Ok(())
}

#[tauri::command]
pub fn preview_stop(app: AppHandle, preview: State<PreviewState>) {
    preview.stop_all();
    let status = {
        let mut g = preview.0.lock().unwrap();
        g.status = Status { state: "stopped".into(), tunnel: g.tunnel, ..Default::default() };
        g.status.clone()
    };
    let _ = app.emit("preview://status", status);
    log(&app, "system", "Preview stopped");
}

#[tauri::command]
pub fn preview_status(preview: State<PreviewState>) -> Status {
    let g = preview.0.lock().unwrap();
    let mut s = g.status.clone();
    if s.state.is_empty() {
        s.state = "stopped".into();
    }
    s.tunnel = g.tunnel;
    s
}

/// Restart the dev server with or without `--tunnel`.
#[tauri::command]
pub fn preview_tunnel(app: AppHandle, preview: State<PreviewState>, enabled: bool) -> Result<(), String> {
    let (project, running) = {
        let mut g = preview.0.lock().unwrap();
        g.tunnel = enabled;
        (g.project.clone(), !matches!(g.status.state.as_str(), "" | "stopped"))
    };
    if let (Some(root), true) = (project, running) {
        log(&app, "system", format!("Restarting preview {} tunnel", if enabled { "with" } else { "without" }));
        start(app, &preview, root, enabled);
    }
    Ok(())
}

/// Write generated files (path → content) into `<project>/.vi/expo/`. Unchanged files are skipped
/// so Metro doesn't reload for nothing.
#[tauri::command]
pub fn preview_write(app: AppHandle, project: State<ProjectState>, project_dir: String, files: HashMap<String, String>) -> Result<Vec<String>, String> {
    let root = require_root(&project, &project_dir)?;
    let expo = root.join(".vi").join("expo");
    if !expo.is_dir() {
        return Err("The preview project doesn't exist yet. Start the preview first.".into());
    }
    let base = canonical(&expo)?;
    let mut written = Vec::new();
    for (rel, content) in files {
        let p = resolve_inside(&base, &rel)?;
        if fs::read_to_string(&p).map(|old| old == content).unwrap_or(false) {
            continue;
        }
        if let Some(parent) = p.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&p, content).map_err(|e| format!("{rel}: {e}"))?;
        written.push(rel);
    }
    // Images added since the preview started (`\assets\x.png` in code) must exist before Metro bundles.
    let _ = sync_assets(&root, &expo);
    // config: packages: install the ones the preview doesn't have yet (in the background).
    if written.iter().any(|w| w == "vi-packages.json") {
        install_packages(app, expo);
    }
    Ok(written)
}

/// A safe npm package name (optionally scoped, optionally with a version): nothing a shell reads specially.
fn package_ok(p: &str) -> bool {
    !p.is_empty()
        && p.len() < 215
        && !p.starts_with('-')
        && p.chars().all(|c| c.is_ascii_alphanumeric() || "@/._-~".contains(c))
        && !p.contains("..")
}

/// The name of a package without its version (`@scope/name@1.2` → `@scope/name`).
fn package_name(p: &str) -> &str {
    let at = if let Some(rest) = p.strip_prefix('@') { rest.find('@').map(|i| i + 1) } else { p.find('@') };
    at.map_or(p, |i| &p[..i])
}

/// A package with its own Android / iOS code (or a config plugin that changes the native project)
/// needs a phone build; Expo Go only has the native code Expo ships with.
fn has_native_code(dir: &Path) -> bool {
    if dir.join("android").is_dir() || dir.join("ios").is_dir() || dir.join("app.plugin.js").is_file() {
        return true;
    }
    fs::read_dir(dir).map(|rd| rd.flatten().any(|e| e.path().extension().is_some_and(|x| x == "podspec"))).unwrap_or(false)
}

/// `npx expo install` the packages from vi-packages.json that node_modules lacks. Metro picks them up
/// when it finishes; the Preview log shows what happened.
fn install_packages(app: AppHandle, expo: PathBuf) {
    let Ok(text) = fs::read_to_string(expo.join("vi-packages.json")) else { return };
    let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) else { return };
    let wanted: Vec<String> = v.get("packages").and_then(|x| x.as_array()).map(|a| {
        a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()
    }).unwrap_or_default();
    let mut missing = Vec::new();
    for p in wanted {
        if !package_ok(&p) {
            log(&app, "system", format!("⚠ \"{p}\" is not an npm package name; skipped"));
            continue;
        }
        if !expo.join("node_modules").join(package_name(&p)).join("package.json").is_file() {
            missing.push(p);
        }
    }
    if missing.is_empty() {
        return;
    }
    std::thread::spawn(move || {
        let mut args = vec!["npx", "expo", "install"];
        args.extend(missing.iter().map(String::as_str));
        log(&app, "system", format!("$ {}", args.join(" ")));
        let mut cmd = shell(&args);
        cmd.current_dir(&expo).env("FORCE_COLOR", "0").env("EXPO_NO_TELEMETRY", "1");
        match cmd.output() {
            Ok(out) => {
                for line in String::from_utf8_lossy(&out.stdout).lines().chain(String::from_utf8_lossy(&out.stderr).lines()) {
                    if !line.trim().is_empty() {
                        log(&app, "stdout", line.to_string());
                    }
                }
                if out.status.success() {
                    for p in &missing {
                        let name = package_name(p);
                        let note = if has_native_code(&expo.join("node_modules").join(name)) {
                            format!("{name} has native code: it works in a phone build, not in Expo Go")
                        } else {
                            format!("{name} works in Expo Go")
                        };
                        log(&app, "system", format!("Installed {name}. {note}"));
                    }
                } else {
                    log(&app, "system", format!("⚠ Could not install {}. See the lines above.", missing.join(", ")));
                }
            }
            Err(e) => log(&app, "system", format!("⚠ Could not run npx expo install: {e}")),
        }
    });
}

/// Copy `<project>/assets/` into `<project>/.vi/expo/assets/`, so `require('./assets/…')` in the
/// generated App.tsx finds the project's files. Only new or changed files are copied.
/// When the template lists packages (or versions) the project's preview lacks, copy the template's
/// package.json / package-lock.json over and add its app.json plugins. True when npm install must run.
pub fn refresh_packages(template: &Path, expo: &Path) -> bool {
    use serde_json::Value;
    let read = |p: &Path| fs::read_to_string(p).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok());
    let (Some(want), Some(have)) = (read(&template.join("package.json")), read(&expo.join("package.json"))) else {
        return false;
    };
    let stale = ["dependencies", "devDependencies"].iter().any(|k| {
        want.get(*k).and_then(Value::as_object).is_some_and(|w| {
            w.iter().any(|(name, ver)| have.get(*k).and_then(|h| h.get(name)) != Some(ver))
        })
    });
    if !stale {
        return false;
    }
    let _ = fs::copy(template.join("package.json"), expo.join("package.json"));
    if template.join("package-lock.json").is_file() {
        let _ = fs::copy(template.join("package-lock.json"), expo.join("package-lock.json"));
    }
    // Config plugins (expo-audio, expo-video) belong in app.json too; keep everything else.
    if let (Some(t), Some(mut a)) = (read(&template.join("app.json")), read(&expo.join("app.json"))) {
        if let Some(tp) = t.pointer("/expo/plugins").and_then(Value::as_array).cloned() {
            if let Some(e) = a.get_mut("expo").and_then(Value::as_object_mut) {
                let list = e.entry("plugins").or_insert_with(|| Value::Array(vec![]));
                if let Some(arr) = list.as_array_mut() {
                    for p in tp {
                        if !arr.contains(&p) {
                            arr.push(p);
                        }
                    }
                }
            }
            if let Ok(s) = serde_json::to_string_pretty(&a) {
                let _ = fs::write(expo.join("app.json"), s + "
");
            }
        }
    }
    true
}

pub fn sync_assets(root: &Path, expo: &Path) -> std::io::Result<()> {
    fn walk(from: &Path, to: &Path) -> std::io::Result<()> {
        fs::create_dir_all(to)?;
        for e in fs::read_dir(from)? {
            let e = e?;
            let (src, dst) = (e.path(), to.join(e.file_name()));
            if e.file_type()?.is_dir() {
                walk(&src, &dst)?;
            } else {
                let changed = match (fs::metadata(&src), fs::metadata(&dst)) {
                    (Ok(a), Ok(b)) => a.len() != b.len() || a.modified().ok() > b.modified().ok(),
                    _ => true,
                };
                if changed {
                    fs::copy(&src, &dst)?;
                }
            }
        }
        Ok(())
    }
    let from = root.join("assets");
    if from.is_dir() { walk(&from, &expo.join("assets")) } else { Ok(()) }
}

#[derive(Serialize)]
pub struct NodeInfo {
    pub node: Option<String>,
    pub npm: Option<String>,
    pub npx: Option<String>,
}

#[tauri::command]
pub async fn check_node() -> NodeInfo {
    tauri::async_runtime::spawn_blocking(|| NodeInfo {
        node: tool_version("node"),
        npm: tool_version("npm"),
        npx: tool_version("npx"),
    })
    .await
    .unwrap_or(NodeInfo { node: None, npm: None, npx: None })
}

#[cfg(test)]
mod native_tests {
    use super::*;

    #[test]
    fn native_code_is_found() {
        let base = std::env::temp_dir().join(format!("vi-native-test-{}", std::process::id()));
        let js = base.join("plain");
        let native = base.join("native");
        let pod = base.join("pod");
        for d in [&js, &native.join("android"), &pod] {
            fs::create_dir_all(d).unwrap();
        }
        fs::write(js.join("index.js"), "").unwrap();
        fs::write(pod.join("Thing.podspec"), "").unwrap();
        assert!(!has_native_code(&js));
        assert!(has_native_code(&native));
        assert!(has_native_code(&pod));
        let _ = fs::remove_dir_all(&base);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn strips_ansi() {
        assert_eq!(strip_ansi("\u{1b}[32mok\u{1b}[39m done\r"), "ok done");
    }
}
