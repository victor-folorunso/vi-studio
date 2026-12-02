//! Integrated terminal: real pseudo-terminals (ConPTY on Windows) via `portable-pty`.
//!
//!   term_spawn(cwd?, shell?, cols, rows) → id
//!   term_write(id, data) / term_resize(id, cols, rows) / term_kill(id)
//!   events: `term://data/{id}` (string chunks), `term://exit/{id}`

use crate::project::{current_root, resolve_inside, ProjectState};
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use std::thread;
use tauri::{AppHandle, Emitter, State};

struct Term {
    writer: Box<dyn Write + Send>,
    master: Box<dyn MasterPty + Send>,
    child: Box<dyn Child + Send + Sync>,
}

#[derive(Default)]
pub struct TermState {
    terms: Mutex<HashMap<u32, Term>>,
    next: AtomicU32,
}

impl TermState {
    pub fn kill_all(&self) {
        let mut map = self.terms.lock().unwrap();
        for (_, mut t) in map.drain() {
            let _ = t.child.kill();
        }
    }
}

#[derive(Serialize)]
pub struct ShellInfo {
    pub id: String,
    pub label: String,
}

fn which(exe: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path).map(|d| d.join(exe)).find(|p| p.is_file())
}

fn git_bash() -> Option<PathBuf> {
    let candidates = [
        r"C:\Program Files\Git\bin\bash.exe",
        r"C:\Program Files (x86)\Git\bin\bash.exe",
    ];
    candidates.iter().map(PathBuf::from).find(|p| p.is_file()).or_else(|| {
        // Next to git.exe: <Git>\cmd\git.exe → <Git>\bin\bash.exe
        which("git.exe").and_then(|g| g.parent()?.parent().map(|r| r.join("bin").join("bash.exe"))).filter(|p| p.is_file())
    })
}

fn shell_command(id: &str) -> Option<CommandBuilder> {
    #[cfg(windows)]
    {
        match id {
            "cmd" => Some(CommandBuilder::new("cmd.exe")),
            "gitbash" => git_bash().map(|b| {
                let mut c = CommandBuilder::new(b);
                c.args(["--login", "-i"]);
                c
            }),
            _ => {
                let exe = if which("pwsh.exe").is_some() { "pwsh.exe" } else { "powershell.exe" };
                let mut c = CommandBuilder::new(exe);
                c.arg("-NoLogo");
                Some(c)
            }
        }
    }
    #[cfg(not(windows))]
    {
        let _ = id;
        let sh = std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".into());
        Some(CommandBuilder::new(sh))
    }
}

#[tauri::command]
pub fn term_shells() -> Vec<ShellInfo> {
    let mut out = Vec::new();
    #[cfg(windows)]
    {
        let ps = if which("pwsh.exe").is_some() { "PowerShell 7" } else { "PowerShell" };
        out.push(ShellInfo { id: "powershell".into(), label: ps.into() });
        out.push(ShellInfo { id: "cmd".into(), label: "Command Prompt".into() });
        if git_bash().is_some() {
            out.push(ShellInfo { id: "gitbash".into(), label: "Git Bash".into() });
        }
    }
    #[cfg(not(windows))]
    out.push(ShellInfo { id: "default".into(), label: "Shell".into() });
    out
}

/// Start directory: `cwd` (relative to the project) if it's inside the open project,
/// else the project root, else the home folder.
fn start_dir(project: &ProjectState, cwd: Option<String>) -> PathBuf {
    if let Ok(root) = current_root(project) {
        if let Some(rel) = cwd {
            if let Ok(p) = resolve_inside(&root, &rel) {
                if p.is_dir() {
                    return p;
                }
            }
        }
        return root;
    }
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(|| Path::new(".").to_path_buf())
}

#[tauri::command]
pub fn term_spawn(
    app: AppHandle,
    project: State<ProjectState>,
    terms: State<TermState>,
    cwd: Option<String>,
    shell: Option<String>,
    cols: u16,
    rows: u16,
) -> Result<u32, String> {
    let size = PtySize { rows: rows.max(2), cols: cols.max(10), pixel_width: 0, pixel_height: 0 };
    let pair = native_pty_system().openpty(size).map_err(|e| e.to_string())?;
    let mut cmd = shell_command(shell.as_deref().unwrap_or("powershell")).ok_or("That shell was not found")?;
    let dir = start_dir(&project, cwd);
    cmd.cwd(crate::project::display_path(&dir));
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");
    let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
    drop(pair.slave);
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    let id = terms.next.fetch_add(1, Ordering::SeqCst) + 1;
    terms.terms.lock().unwrap().insert(id, Term { writer, master: pair.master, child });

    thread::spawn(move || {
        let mut buf = [0u8; 16 * 1024];
        let mut pending: Vec<u8> = Vec::new();
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    pending.extend_from_slice(&buf[..n]);
                    // Emit only complete UTF-8; keep a split multi-byte char for the next read.
                    let valid = match std::str::from_utf8(&pending) {
                        Ok(_) => pending.len(),
                        Err(e) if e.error_len().is_none() => e.valid_up_to(),
                        Err(_) => pending.len(),
                    };
                    if valid > 0 {
                        let chunk: Vec<u8> = pending.drain(..valid).collect();
                        let _ = app.emit(&format!("term://data/{id}"), String::from_utf8_lossy(&chunk).to_string());
                    }
                }
            }
        }
        let _ = app.emit(&format!("term://exit/{id}"), ());
    });
    Ok(id)
}

#[tauri::command]
pub fn term_write(terms: State<TermState>, id: u32, data: String) -> Result<(), String> {
    let mut map = terms.terms.lock().unwrap();
    let t = map.get_mut(&id).ok_or("No such terminal")?;
    t.writer.write_all(data.as_bytes()).map_err(|e| e.to_string())?;
    t.writer.flush().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn term_resize(terms: State<TermState>, id: u32, cols: u16, rows: u16) -> Result<(), String> {
    let map = terms.terms.lock().unwrap();
    let t = map.get(&id).ok_or("No such terminal")?;
    t.master
        .resize(PtySize { rows: rows.max(2), cols: cols.max(10), pixel_width: 0, pixel_height: 0 })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn term_kill(terms: State<TermState>, id: u32) {
    if let Some(mut t) = terms.terms.lock().unwrap().remove(&id) {
        let _ = t.child.kill();
    }
}
