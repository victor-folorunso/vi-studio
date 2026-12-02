//! Node.js for people who don't have it: the preview (Expo) and store builds (eas-cli) run on
//! Node. When `node` isn't on PATH, Studio downloads the official portable Node.js LTS from
//! nodejs.org once, into `<app data>/node/`, and puts it first on this process's PATH. Every
//! child process (npm install, expo, terminals, eas) then finds it. Nothing is installed system-wide.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tauri::{AppHandle, Manager};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

fn quiet(mut c: Command) -> Command {
    #[cfg(windows)]
    c.creation_flags(0x0800_0000);
    c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped());
    c
}

fn node_root(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("node"))
}

/// Folder holding `node` / `npm` / `npx` inside an unpacked Node.js download.
fn bin_dir(unpacked: &Path) -> PathBuf {
    if cfg!(windows) {
        unpacked.to_path_buf()
    } else {
        unpacked.join("bin")
    }
}

/// The portable Node.js Studio downloaded earlier, if any.
pub fn installed(app: &AppHandle) -> Option<PathBuf> {
    let root = node_root(app)?;
    let name = fs::read_to_string(root.join("current.txt")).ok()?;
    let bin = bin_dir(&root.join(name.trim()));
    let exe = bin.join(if cfg!(windows) { "node.exe" } else { "node" });
    exe.is_file().then_some(bin)
}

/// Put Studio's own Node.js first on PATH (when it has one). Called at startup and after a download.
pub fn activate(app: &AppHandle) {
    if let Some(bin) = installed(app) {
        let old = std::env::var_os("PATH").unwrap_or_default();
        let mut parts: Vec<PathBuf> = std::env::split_paths(&old).filter(|p| p != &bin).collect();
        parts.insert(0, bin);
        if let Ok(joined) = std::env::join_paths(parts) {
            std::env::set_var("PATH", joined);
        }
    }
}

fn platform_file() -> Option<(&'static str, &'static str)> {
    // (key in index.json `files`, archive suffix)
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("windows", "x86_64") => Some(("win-x64-zip", "win-x64.zip")),
        ("windows", "aarch64") => Some(("win-arm64-zip", "win-arm64.zip")),
        ("macos", "aarch64") => Some(("osx-arm64-tar", "darwin-arm64.tar.gz")),
        ("macos", "x86_64") => Some(("osx-x64-tar", "darwin-x64.tar.gz")),
        ("linux", "x86_64") => Some(("linux-x64", "linux-x64.tar.xz")),
        ("linux", "aarch64") => Some(("linux-arm64", "linux-arm64.tar.xz")),
        _ => None,
    }
}

/// Download and unpack the newest Node.js LTS (about 40 MB). Blocking; call from a worker thread.
pub fn download(app: &AppHandle) -> Result<PathBuf, String> {
    let root = node_root(app).ok_or("No app data folder")?;
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    let (key, suffix) = platform_file().ok_or("Node.js has no download for this kind of computer.")?;
    let out = quiet(Command::new("curl"))
        .args(["-sL", "--fail", "--max-time", "30", "https://nodejs.org/dist/index.json"])
        .stdout(Stdio::piped())
        .output()
        .map_err(|e| format!("curl isn't available: {e}"))?;
    if !out.status.success() {
        return Err("Couldn't reach nodejs.org. Check the internet connection.".into());
    }
    let list: serde_json::Value = serde_json::from_slice(&out.stdout).map_err(|e| e.to_string())?;
    let version = list
        .as_array()
        .and_then(|a| {
            a.iter().find(|r| {
                r["lts"].as_str().is_some() && r["files"].as_array().is_some_and(|f| f.iter().any(|x| x == key))
            })
        })
        .and_then(|r| r["version"].as_str())
        .ok_or("No Node.js LTS release was found.")?
        .to_string();
    let file = format!("node-{version}-{suffix}");
    let url = format!("https://nodejs.org/dist/{version}/{file}");
    let archive = root.join(&file);
    let st = quiet(Command::new("curl"))
        .args(["-L", "--fail", "--retry", "3", "-s", "-S", "-C", "-", "-o"])
        .arg(&archive)
        .arg(&url)
        .status()
        .map_err(|e| e.to_string())?;
    if !st.success() {
        return Err(format!("Downloading Node.js failed ({url})."));
    }
    let st = quiet(Command::new("tar")).arg("-xf").arg(&archive).arg("-C").arg(&root).status().map_err(|e| e.to_string())?;
    if !st.success() {
        return Err("Couldn't unpack Node.js.".into());
    }
    let _ = fs::remove_file(&archive);
    let folder = file.trim_end_matches(".zip").trim_end_matches(".tar.gz").trim_end_matches(".tar.xz").to_string();
    if !bin_dir(&root.join(&folder)).is_dir() {
        return Err("The Node.js download didn't contain what was expected.".into());
    }
    fs::write(root.join("current.txt"), &folder).map_err(|e| e.to_string())?;
    activate(app);
    Ok(bin_dir(&root.join(folder)))
}
