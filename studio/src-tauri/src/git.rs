//! Source control (Git) for the open project.
//!
//! Every git call goes through `git()`: `std::process::Command` with explicit arguments (never a
//! shell string), `current_dir` = the open project, no console window on Windows, and
//! `GIT_TERMINAL_PROMPT=0` so git never waits on a prompt nobody can see. Sign-in for pushes is left
//! to Git Credential Manager, which opens its own browser / window prompt on Windows.
//!
//! Git for people who don't have it (Windows): Studio downloads the official MinGit build from the
//! `git-for-windows/git` GitHub releases into `<app data>/git/`, and puts its `cmd/` folder first on
//! this process's PATH (same pattern as `node.rs`). MinGit ships Git Credential Manager, so a push to
//! GitHub opens the normal "Sign in with your browser" window.

use crate::project::{canonical, current_root, display_path, resolve_inside, ProjectState};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use tauri::{AppHandle, Manager, State};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Lines added to `.gitignore` when Studio creates a repository (only the missing ones).
const GITIGNORE: &[&str] = &[".vi/", "node_modules/", ".expo/", ".DS_Store", "Thumbs.db"];

// ── Running git ─────────────────────────────────────────────────────────────

fn hide_window(c: &mut Command) {
    #[cfg(windows)]
    c.creation_flags(CREATE_NO_WINDOW);
    #[cfg(not(windows))]
    let _ = c;
}

/// A `git` command in `dir` with Studio's safe defaults.
fn git(dir: &Path) -> Command {
    let mut c = Command::new("git");
    hide_window(&mut c);
    c.current_dir(dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_MERGE_AUTOEDIT", "no")
        .args(["-c", "core.quotepath=false", "-c", "color.ui=false"]);
    c
}

fn exec(mut c: Command) -> Result<Output, String> {
    c.output().map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            "Git isn't installed.".to_string()
        } else {
            format!("Couldn't run git: {e}")
        }
    })
}

/// Run git; stdout on success, a friendly message from stderr on failure.
fn run(dir: &Path, args: &[&str]) -> Result<String, String> {
    let mut c = git(dir);
    c.args(args);
    let out = exec(c)?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).to_string())
    } else {
        Err(friendly(&String::from_utf8_lossy(&out.stderr), &String::from_utf8_lossy(&out.stdout)))
    }
}

/// `args`, then `--`, then the paths.
fn run_paths(dir: &Path, args: &[&str], paths: &[String]) -> Result<String, String> {
    let mut all: Vec<&str> = args.to_vec();
    all.push("--");
    all.extend(paths.iter().map(|s| s.as_str()));
    run(dir, &all)
}

/// Turn git's stderr into something a beginner can act on.
pub fn friendly(stderr: &str, stdout: &str) -> String {
    let e = stderr.trim();
    let low = e.to_lowercase();
    let has = |s: &str| low.contains(s);
    if has("authentication failed")
        || has("could not read username")
        || has("could not read password")
        || has("terminal prompts disabled")
        || has("invalid username or password")
        || has("permission denied (publickey)")
        || (has("403") && has("unable to access"))
    {
        return "Git couldn't sign in to the server. On Windows, Git Credential Manager opens a sign-in window (check behind Vi Studio); \
                finish signing in there and try again. If no window appears, open a terminal in Vi Studio, run `git push` once and sign in, \
                or install the GitHub CLI and run `gh auth login`."
            .into();
    }
    if has("could not resolve host") || has("failed to connect") || has("couldn't connect") || has("timed out") {
        return "Can't reach the server. Check the internet connection and try again.".into();
    }
    if has("repository not found") {
        return "The repository wasn't found. Check the URL, and that your account can open it.".into();
    }
    if has("src refspec") && has("does not match any") {
        return "There's nothing to push yet: make a commit first.".into();
    }
    if has("[rejected]") && (has("fetch first") || has("non-fast-forward")) {
        return "The remote has commits you don't have yet. Pull first, then push again.".into();
    }
    if has("please tell me who you are") || has("unable to auto-detect email") {
        return "Git needs your name and email before it can commit.".into();
    }
    if has("would be overwritten by checkout") || has("would be overwritten by merge") {
        return "You have changes that this would overwrite. Commit them (or discard them) first.".into();
    }
    if has("detected dubious ownership") {
        return "Git doesn't trust this folder because it belongs to another Windows user. Open a terminal and run the \
                `git config --global --add safe.directory …` command Git suggests, then refresh."
            .into();
    }
    if has("divergent branches") {
        return "Your branch and the remote both have new commits. Pull again to merge them.".into();
    }
    if has("conflict") && (has("automatic merge failed") || stdout.to_lowercase().contains("automatic merge failed")) {
        return "Pulled, but some files conflict. Open them, pick the changes to keep, then stage and commit.".into();
    }
    if stdout.to_lowercase().contains("automatic merge failed") {
        return "Pulled, but some files conflict. Open them, pick the changes to keep, then stage and commit.".into();
    }
    if has("nothing to commit") || stdout.contains("nothing to commit") {
        return "There's nothing to commit.".into();
    }
    let msg: Vec<&str> = e
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty() && !l.starts_with("hint:"))
        .collect();
    let text = msg.iter().rev().take(4).rev().cloned().collect::<Vec<_>>().join("\n");
    let text = text.trim_start_matches("fatal: ").trim_start_matches("error: ").to_string();
    if text.is_empty() {
        let o = stdout.trim();
        if o.is_empty() { "Git failed.".into() } else { o.to_string() }
    } else {
        text
    }
}

/// The open project folder in a form git is happy with (no `\\?\` prefix).
fn project_dir(state: &ProjectState) -> Result<PathBuf, String> {
    let root = current_root(state)?;
    Ok(PathBuf::from(display_path(&root)))
}

/// Paths from the UI: relative to the project, must stay inside it. Returned with forward slashes.
fn checked_paths(root: &Path, paths: &[String]) -> Result<Vec<String>, String> {
    let canon = canonical(root)?;
    paths
        .iter()
        .map(|p| {
            if p.is_empty() || p.starts_with('-') {
                return Err(format!("Path not allowed: {p}"));
            }
            resolve_inside(&canon, p)?;
            Ok(p.replace('\\', "/"))
        })
        .collect()
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

// ── Status parsing (`git status --porcelain=v2 --branch -z`) ─────────────────

#[derive(Serialize, Debug, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Change {
    pub path: String,
    /// Old path of a rename/copy.
    pub orig_path: Option<String>,
    /// Index (staged) status: '.', M, A, D, R, C, T, U, or '?' for untracked.
    pub x: String,
    /// Working tree status: '.', M, A, D, T, U, or '?' for untracked.
    pub y: String,
    pub conflict: bool,
}

#[derive(Serialize, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Parsed {
    /// None when HEAD is detached.
    pub branch: Option<String>,
    /// None before the first commit.
    pub oid: Option<String>,
    pub upstream: Option<String>,
    pub ahead: u32,
    pub behind: u32,
    pub files: Vec<Change>,
}

pub fn parse_status(raw: &[u8]) -> Parsed {
    let mut p = Parsed::default();
    let tokens: Vec<String> = raw.split(|b| *b == 0).map(|t| String::from_utf8_lossy(t).to_string()).collect();
    let mut i = 0;
    while i < tokens.len() {
        let t = &tokens[i];
        i += 1;
        if t.is_empty() {
            continue;
        }
        if let Some(h) = t.strip_prefix("# ") {
            let (key, val) = h.split_once(' ').unwrap_or((h, ""));
            match key {
                "branch.oid" => p.oid = (val != "(initial)").then(|| val.to_string()),
                "branch.head" => p.branch = (val != "(detached)").then(|| val.to_string()),
                "branch.upstream" => p.upstream = Some(val.to_string()),
                "branch.ab" => {
                    for part in val.split(' ') {
                        if let Some(n) = part.strip_prefix('+') {
                            p.ahead = n.parse().unwrap_or(0);
                        } else if let Some(n) = part.strip_prefix('-') {
                            p.behind = n.parse().unwrap_or(0);
                        }
                    }
                }
                _ => {}
            }
            continue;
        }
        let kind = t.as_bytes()[0];
        let xy = |s: &str| -> (String, String) {
            let mut c = s.chars();
            (c.next().unwrap_or('.').to_string(), c.next().unwrap_or('.').to_string())
        };
        match kind {
            b'1' => {
                let f: Vec<&str> = t.splitn(9, ' ').collect();
                if f.len() == 9 {
                    let (x, y) = xy(f[1]);
                    p.files.push(Change { path: f[8].to_string(), orig_path: None, x, y, conflict: false });
                }
            }
            b'2' => {
                let f: Vec<&str> = t.splitn(10, ' ').collect();
                let orig = tokens.get(i).cloned();
                i += 1;
                if f.len() == 10 {
                    let (x, y) = xy(f[1]);
                    p.files.push(Change { path: f[9].to_string(), orig_path: orig, x, y, conflict: false });
                }
            }
            b'u' => {
                let f: Vec<&str> = t.splitn(11, ' ').collect();
                if f.len() == 11 {
                    let (x, y) = xy(f[1]);
                    p.files.push(Change { path: f[10].to_string(), orig_path: None, x, y, conflict: true });
                }
            }
            b'?' => {
                if let Some(path) = t.strip_prefix("? ") {
                    p.files.push(Change { path: path.to_string(), orig_path: None, x: "?".into(), y: "?".into(), conflict: false });
                }
            }
            _ => {} // '!' ignored files
        }
    }
    p
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Commit {
    pub hash: String,
    pub short: String,
    pub subject: String,
    pub author: String,
    /// Unix seconds.
    pub time: i64,
}

const LOG_FORMAT: &str = "--format=%H%x1f%h%x1f%s%x1f%an%x1f%at%x1e";

pub fn parse_log(raw: &str) -> Vec<Commit> {
    raw.split('\u{1e}')
        .filter_map(|rec| {
            let rec = rec.trim_matches(|c| c == '\n' || c == '\r');
            if rec.is_empty() {
                return None;
            }
            let f: Vec<&str> = rec.split('\u{1f}').collect();
            (f.len() >= 5).then(|| Commit {
                hash: f[0].to_string(),
                short: f[1].to_string(),
                subject: f[2].to_string(),
                author: f[3].to_string(),
                time: f[4].trim().parse().unwrap_or(0),
            })
        })
        .collect()
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Branch {
    pub name: String,
    pub current: bool,
    pub remote: bool,
    pub upstream: Option<String>,
}

pub fn parse_branches(raw: &str) -> Vec<Branch> {
    raw.lines()
        .filter_map(|l| {
            let f: Vec<&str> = l.split('\0').collect();
            if f.len() < 4 {
                return None;
            }
            let full = f[1];
            if full.starts_with("refs/remotes/") && full.ends_with("/HEAD") {
                return None;
            }
            Some(Branch {
                name: f[2].to_string(),
                current: f[0] == "*",
                remote: full.starts_with("refs/remotes/"),
                upstream: (!f[3].is_empty()).then(|| f[3].to_string()),
            })
        })
        .collect()
}

// ── Git itself: detect / download ────────────────────────────────────────────

fn git_root(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("git"))
}

/// `cmd/` of the portable Git Studio downloaded earlier, if any.
pub fn installed(app: &AppHandle) -> Option<PathBuf> {
    let root = git_root(app)?;
    let name = fs::read_to_string(root.join("current.txt")).ok()?;
    let cmd = root.join(name.trim()).join("cmd");
    cmd.join("git.exe").is_file().then_some(cmd)
}

/// Put Studio's own Git first on PATH (when it has one). Called at startup and after a download.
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

fn git_version() -> Option<String> {
    let mut c = Command::new("git");
    hide_window(&mut c);
    c.arg("--version").stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let out = c.output().ok()?;
    if !out.status.success() {
        return None;
    }
    let v = String::from_utf8_lossy(&out.stdout).trim().to_string();
    (!v.is_empty()).then_some(v)
}

/// MinGit asset suffix for this computer (Windows only).
fn mingit_suffix() -> Option<&'static str> {
    if !cfg!(windows) {
        return None;
    }
    match std::env::consts::ARCH {
        "x86_64" => Some("-64-bit.zip"),
        "aarch64" => Some("-arm64.zip"),
        "x86" => Some("-32-bit.zip"),
        _ => None,
    }
}

/// Pick the MinGit zip (not the busybox flavour) for this computer from a GitHub release JSON.
/// Returns (file name, url, sha256 if GitHub lists one).
pub fn pick_mingit(release: &serde_json::Value, suffix: &str) -> Option<(String, String, Option<String>)> {
    release["assets"].as_array()?.iter().find_map(|a| {
        let name = a["name"].as_str()?;
        if !name.starts_with("MinGit-") || name.contains("busybox") || !name.ends_with(suffix) {
            return None;
        }
        let url = a["browser_download_url"].as_str()?;
        if !url.starts_with("https://github.com/git-for-windows/git/releases/download/") {
            return None;
        }
        let sha = a["digest"].as_str().and_then(|d| d.strip_prefix("sha256:")).map(|s| s.to_lowercase());
        Some((name.to_string(), url.to_string(), sha))
    })
}

fn curl() -> Command {
    let mut c = Command::new("curl");
    hide_window(&mut c);
    c.stdin(Stdio::null()).stderr(Stdio::piped());
    c
}

/// SHA-256 of a file using Windows' built-in certutil.
#[cfg(windows)]
fn sha256_of(file: &Path) -> Option<String> {
    let mut c = Command::new("certutil");
    hide_window(&mut c);
    let out = c.arg("-hashfile").arg(file).arg("SHA256").stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).output().ok()?;
    let text = String::from_utf8_lossy(&out.stdout).to_string();
    text.lines()
        .map(|l| l.trim().replace(' ', "").to_lowercase())
        .find(|l| l.len() == 64 && l.chars().all(|c| c.is_ascii_hexdigit()))
}
#[cfg(not(windows))]
fn sha256_of(_file: &Path) -> Option<String> {
    None
}

/// Download and unpack the newest MinGit (about 50 MB). Blocking.
fn download(app: &AppHandle) -> Result<String, String> {
    let suffix = mingit_suffix().ok_or("Vi Studio can only download Git on Windows.")?;
    let root = git_root(app).ok_or("No app data folder")?;
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    let out = curl()
        .args(["-sL", "--fail", "--max-time", "30", "-H", "Accept: application/vnd.github+json"])
        .arg("https://api.github.com/repos/git-for-windows/git/releases/latest")
        .stdout(Stdio::piped())
        .output()
        .map_err(|e| format!("curl isn't available: {e}"))?;
    if !out.status.success() {
        return Err("Couldn't reach GitHub to download Git. Check the internet connection, or install Git from https://git-scm.com.".into());
    }
    let release: serde_json::Value = serde_json::from_slice(&out.stdout).map_err(|e| e.to_string())?;
    let (file, url, sha) = pick_mingit(&release, suffix).ok_or("No Git for Windows download was found for this computer.")?;
    let archive = root.join(&file);
    let st = curl()
        .args(["-L", "--fail", "--retry", "3", "-s", "-S", "-o"])
        .arg(&archive)
        .arg(&url)
        .stdout(Stdio::null())
        .status()
        .map_err(|e| e.to_string())?;
    if !st.success() {
        let _ = fs::remove_file(&archive);
        return Err(format!("Downloading Git failed ({url})."));
    }
    if let Some(want) = sha {
        match sha256_of(&archive) {
            Some(got) if got == want => {}
            Some(_) => {
                let _ = fs::remove_file(&archive);
                return Err("The Git download was damaged (checksum mismatch). Try again.".into());
            }
            None => {} // certutil unavailable: HTTPS from GitHub is still checked
        }
    }
    // MinGit zips have no top folder: unpack into one named after the file.
    let folder = file.trim_end_matches(".zip").to_string();
    let dest = root.join(&folder);
    let _ = fs::remove_dir_all(&dest);
    fs::create_dir_all(&dest).map_err(|e| e.to_string())?;
    let mut tar = Command::new("tar");
    hide_window(&mut tar);
    let st = tar.arg("-xf").arg(&archive).arg("-C").arg(&dest).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped()).status().map_err(|e| e.to_string())?;
    let _ = fs::remove_file(&archive);
    if !st.success() || !dest.join("cmd").join("git.exe").is_file() {
        return Err("Couldn't unpack Git.".into());
    }
    fs::write(root.join("current.txt"), &folder).map_err(|e| e.to_string())?;
    activate(app);
    git_version().ok_or_else(|| "Git was downloaded but doesn't start.".to_string())
}

// ── Commands ─────────────────────────────────────────────────────────────────

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitInfo {
    /// `git --version`, or None when git isn't available.
    pub version: Option<String>,
    /// Running Studio's own downloaded Git.
    pub bundled: bool,
    /// Studio can download Git on this computer.
    pub can_download: bool,
    pub os: String,
}

#[tauri::command]
pub async fn git_info(app: AppHandle) -> Result<GitInfo, String> {
    blocking(move || {
        Ok(GitInfo {
            version: git_version(),
            bundled: installed(&app).is_some(),
            can_download: mingit_suffix().is_some(),
            os: std::env::consts::OS.to_string(),
        })
    })
    .await
}

#[tauri::command]
pub async fn git_download(app: AppHandle) -> Result<String, String> {
    blocking(move || download(&app)).await
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct RepoStatus {
    /// The project folder is the top of a git repository.
    pub repo: bool,
    /// The project sits inside another repository (its top folder).
    pub parent_repo: Option<String>,
    #[serde(flatten)]
    pub parsed: Parsed,
    pub remote: Option<String>,
    pub remote_url: Option<String>,
    pub merging: bool,
}

fn same_dir(a: &Path, b: &Path) -> bool {
    match (canonical(a), canonical(b)) {
        (Ok(x), Ok(y)) => x == y,
        _ => false,
    }
}

fn first_remote(dir: &Path) -> (Option<String>, Option<String>) {
    let names = run(dir, &["remote"]).unwrap_or_default();
    let list: Vec<&str> = names.lines().map(|l| l.trim()).filter(|l| !l.is_empty()).collect();
    let Some(name) = list.iter().find(|n| **n == "origin").or(list.first()).map(|s| s.to_string()) else {
        return (None, None);
    };
    let url = run(dir, &["remote", "get-url", &name]).ok().map(|u| u.trim().to_string());
    (Some(name), url)
}

fn status_of(dir: &Path) -> Result<RepoStatus, String> {
    let top = match run(dir, &["rev-parse", "--show-toplevel"]) {
        Ok(t) => t.trim().to_string(),
        Err(e) => {
            let low = e.to_lowercase();
            if low.contains("not a git repository") {
                return Ok(RepoStatus::default());
            }
            return Err(e);
        }
    };
    if !same_dir(Path::new(&top), dir) {
        return Ok(RepoStatus { parent_repo: Some(top), ..Default::default() });
    }
    let mut c = git(dir);
    c.args(["--no-optional-locks", "status", "--porcelain=v2", "--branch", "-z", "--untracked-files=all"]);
    let out = exec(c)?;
    if !out.status.success() {
        return Err(friendly(&String::from_utf8_lossy(&out.stderr), ""));
    }
    let parsed = parse_status(&out.stdout);
    let (remote, remote_url) = first_remote(dir);
    let git_dir = run(dir, &["rev-parse", "--git-dir"]).map(|g| dir.join(g.trim())).unwrap_or_else(|_| dir.join(".git"));
    Ok(RepoStatus { repo: true, parent_repo: None, parsed, remote, remote_url, merging: git_dir.join("MERGE_HEAD").is_file() })
}

#[tauri::command]
pub async fn git_status(state: State<'_, ProjectState>) -> Result<RepoStatus, String> {
    let dir = project_dir(&state)?;
    blocking(move || status_of(&dir)).await
}

/// Append the missing standard lines to .gitignore (keeps everything already there).
fn ensure_gitignore(dir: &Path) -> Result<(), String> {
    let path = dir.join(".gitignore");
    let old = fs::read_to_string(&path).unwrap_or_default();
    let have: Vec<&str> = old.lines().map(|l| l.trim()).collect();
    let missing: Vec<&str> = GITIGNORE
        .iter()
        .copied()
        .filter(|l| !have.contains(l) && !have.contains(&l.trim_end_matches('/')))
        .collect();
    if missing.is_empty() {
        return Ok(());
    }
    let mut text = old.clone();
    if !text.is_empty() && !text.ends_with('\n') {
        text.push('\n');
    }
    for l in missing {
        text.push_str(l);
        text.push('\n');
    }
    fs::write(&path, text).map_err(|e| format!("Couldn't write .gitignore: {e}"))
}

#[tauri::command]
pub async fn git_init(state: State<'_, ProjectState>) -> Result<RepoStatus, String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        if run(&dir, &["init", "-q", "-b", "main"]).is_err() {
            // Older git without -b.
            run(&dir, &["init", "-q"])?;
            let _ = run(&dir, &["symbolic-ref", "HEAD", "refs/heads/main"]);
        }
        ensure_gitignore(&dir)?;
        status_of(&dir)
    })
    .await
}

#[tauri::command]
pub async fn git_stage(state: State<'_, ProjectState>, paths: Vec<String>) -> Result<(), String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        if paths.is_empty() {
            run(&dir, &["add", "-A"])?;
        } else {
            let p = checked_paths(&dir, &paths)?;
            run_paths(&dir, &["add", "-A"], &p)?;
        }
        Ok(())
    })
    .await
}

fn has_head(dir: &Path) -> bool {
    run(dir, &["rev-parse", "--verify", "-q", "HEAD"]).is_ok()
}

#[tauri::command]
pub async fn git_unstage(state: State<'_, ProjectState>, paths: Vec<String>) -> Result<(), String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        let head = has_head(&dir);
        if paths.is_empty() {
            if head {
                run(&dir, &["reset", "-q"])?;
            } else {
                run(&dir, &["rm", "--cached", "-r", "-q", "--ignore-unmatch", "--", "."])?;
            }
        } else {
            let p = checked_paths(&dir, &paths)?;
            if head {
                run_paths(&dir, &["reset", "-q", "HEAD"], &p)?;
            } else {
                run_paths(&dir, &["rm", "--cached", "-r", "-q", "--ignore-unmatch"], &p)?;
            }
        }
        Ok(())
    })
    .await
}

/// Throw away working-tree changes. Tracked files go back to their staged/committed version;
/// untracked files are moved to the Recycle Bin / Trash (not deleted outright).
#[tauri::command]
pub async fn git_discard(state: State<'_, ProjectState>, tracked: Vec<String>, untracked: Vec<String>) -> Result<(), String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        if !tracked.is_empty() {
            let p = checked_paths(&dir, &tracked)?;
            run_paths(&dir, &["checkout", "-q"], &p)?;
        }
        if !untracked.is_empty() {
            let p = checked_paths(&dir, &untracked)?;
            // Only files git really sees as untracked (never anything tracked or ignored).
            let listed = run_paths(&dir, &["ls-files", "-z", "--others", "--exclude-standard"], &p)?;
            let really: Vec<&str> = listed.split('\0').filter(|s| !s.is_empty()).collect();
            let canon = canonical(&dir)?;
            for rel in p.iter().filter(|r| really.contains(&r.as_str())) {
                let full = resolve_inside(&canon, rel)?;
                trash::delete(&full).map_err(|e| format!("Couldn't move {rel} to the trash: {e}"))?;
            }
        }
        Ok(())
    })
    .await
}

#[derive(Serialize)]
pub struct Identity {
    pub name: Option<String>,
    pub email: Option<String>,
}

#[tauri::command]
pub async fn git_identity(state: State<'_, ProjectState>) -> Result<Identity, String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        let get = |k: &str| run(&dir, &["config", "--get", k]).ok().map(|v| v.trim().to_string()).filter(|v| !v.is_empty());
        Ok(Identity { name: get("user.name"), email: get("user.email") })
    })
    .await
}

#[tauri::command]
pub async fn git_set_identity(state: State<'_, ProjectState>, name: String, email: String, global: bool) -> Result<(), String> {
    let dir = project_dir(&state)?;
    let name = name.trim().to_string();
    let email = email.trim().to_string();
    if name.is_empty() || email.is_empty() || name.contains('\n') || email.contains('\n') || !email.contains('@') {
        return Err("Enter a name and an email address.".into());
    }
    blocking(move || {
        let scope = if global { "--global" } else { "--local" };
        run(&dir, &["config", scope, "user.name", &name])?;
        run(&dir, &["config", scope, "user.email", &email])?;
        Ok(())
    })
    .await
}

/// Commit what's staged; `all` first stages every change (new files too), like VS Code's smart commit.
#[tauri::command]
pub async fn git_commit(state: State<'_, ProjectState>, message: String, all: bool) -> Result<String, String> {
    let dir = project_dir(&state)?;
    if message.trim().is_empty() {
        return Err("Type a commit message first.".into());
    }
    blocking(move || {
        if all {
            run(&dir, &["add", "-A"])?;
        }
        run(&dir, &["commit", "-q", "-m", &message])?;
        Ok(run(&dir, &["rev-parse", "--short", "HEAD"])?.trim().to_string())
    })
    .await
}

#[tauri::command]
pub async fn git_log(state: State<'_, ProjectState>, limit: u32) -> Result<Vec<Commit>, String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        if !has_head(&dir) {
            return Ok(Vec::new());
        }
        let n = limit.clamp(1, 500).to_string();
        let raw = run(&dir, &["log", "-n", &n, LOG_FORMAT])?;
        Ok(parse_log(&raw))
    })
    .await
}

#[tauri::command]
pub async fn git_branches(state: State<'_, ProjectState>) -> Result<Vec<Branch>, String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        let raw = run(&dir, &["for-each-ref", "--format=%(HEAD)%00%(refname)%00%(refname:short)%00%(upstream:short)", "refs/heads", "refs/remotes"])?;
        Ok(parse_branches(&raw))
    })
    .await
}

fn check_branch_name(dir: &Path, name: &str) -> Result<(), String> {
    if name.is_empty() || name.starts_with('-') || name.chars().any(|c| c.is_whitespace()) {
        return Err(format!("\"{name}\" isn't a valid branch name."));
    }
    run(dir, &["check-ref-format", "--branch", name]).map(|_| ()).map_err(|_| format!("\"{name}\" isn't a valid branch name."))
}

/// Switch to `name` (`create`: a new branch from here). A remote branch like `origin/x` checks out a local `x` that tracks it.
#[tauri::command]
pub async fn git_checkout(state: State<'_, ProjectState>, name: String, create: bool) -> Result<(), String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        if create {
            check_branch_name(&dir, &name)?;
            if has_head(&dir) {
                run(&dir, &["switch", "-q", "-c", &name])?;
            } else {
                run(&dir, &["symbolic-ref", "HEAD", &format!("refs/heads/{name}")])?;
            }
            return Ok(());
        }
        let branches = parse_branches(&run(&dir, &["for-each-ref", "--format=%(HEAD)%00%(refname)%00%(refname:short)%00%(upstream:short)", "refs/heads", "refs/remotes"])?);
        let b = branches.iter().find(|b| b.name == name).ok_or_else(|| format!("There's no branch called {name}."))?;
        if b.remote {
            let local = name.split_once('/').map(|(_, l)| l.to_string()).unwrap_or(name.clone());
            if branches.iter().any(|x| !x.remote && x.name == local) {
                run(&dir, &["switch", "-q", &local])?;
            } else {
                check_branch_name(&dir, &local)?;
                run(&dir, &["switch", "-q", "-c", &local, "--track", &name])?;
            }
        } else {
            run(&dir, &["switch", "-q", &name])?;
        }
        Ok(())
    })
    .await
}

/// File text at HEAD (`rev` = "HEAD") or in the index (`rev` = "INDEX"); empty when it isn't there.
#[tauri::command]
pub async fn git_show(state: State<'_, ProjectState>, path: String, rev: String) -> Result<String, String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        let p = checked_paths(&dir, std::slice::from_ref(&path))?.remove(0);
        // `<rev>:<path>` can't go after `--`; the fixed prefix keeps it from ever being read as an option.
        let spec = match rev.as_str() {
            "HEAD" => format!("HEAD:{p}"),
            "INDEX" => format!(":{p}"),
            _ => return Err("Unknown revision".into()),
        };
        let mut c = git(&dir);
        c.args(["cat-file", "blob", &spec]);
        let out = exec(c)?;
        if !out.status.success() {
            return Ok(String::new());
        }
        if out.stdout.len() > 5_000_000 {
            return Err("This file is too large to compare.".into());
        }
        if out.stdout.iter().take(8000).any(|b| *b == 0) {
            return Err("This is a binary file.".into());
        }
        Ok(String::from_utf8_lossy(&out.stdout).to_string())
    })
    .await
}

/// `-c credential.helper=manager` when nothing is configured (MinGit has Git Credential Manager
/// but no system setting pointing at it).
fn network_args(dir: &Path) -> Vec<String> {
    if cfg!(windows) && run(dir, &["config", "--get-all", "credential.helper"]).map(|s| s.trim().is_empty()).unwrap_or(true) {
        vec!["-c".into(), "credential.helper=manager".into()]
    } else {
        Vec::new()
    }
}

fn run_network(dir: &Path, args: &[&str]) -> Result<String, String> {
    let mut all: Vec<String> = network_args(dir);
    all.extend(args.iter().map(|s| s.to_string()));
    let refs: Vec<&str> = all.iter().map(|s| s.as_str()).collect();
    run(dir, &refs)
}

#[tauri::command]
pub async fn git_fetch(state: State<'_, ProjectState>) -> Result<(), String> {
    let dir = project_dir(&state)?;
    blocking(move || run_network(&dir, &["fetch", "--prune", "-q"]).map(|_| ())).await
}

#[tauri::command]
pub async fn git_pull(state: State<'_, ProjectState>) -> Result<(), String> {
    let dir = project_dir(&state)?;
    blocking(move || run_network(&dir, &["pull", "--no-rebase", "--no-edit", "-q"]).map(|_| ())).await
}

/// Push the current branch; the first push sets its upstream on the first remote.
#[tauri::command]
pub async fn git_push(state: State<'_, ProjectState>) -> Result<(), String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        let st = status_of(&dir)?;
        let branch = st.parsed.branch.clone().ok_or("You're not on a branch. Create or switch to a branch first.")?;
        if st.parsed.oid.is_none() {
            return Err("There's nothing to push yet: make a commit first.".into());
        }
        if st.parsed.upstream.is_some() {
            run_network(&dir, &["push", "-q"])?;
        } else {
            let remote = st.remote.ok_or("This repository has no remote yet. Use Publish to GitHub first.")?;
            check_branch_name(&dir, &branch)?;
            run_network(&dir, &["push", "-q", "-u", &remote, &branch])?;
        }
        Ok(())
    })
    .await
}

pub fn valid_remote_url(url: &str) -> bool {
    let u = url.trim();
    !u.is_empty()
        && !u.starts_with('-')
        && !u.chars().any(|c| c.is_whitespace() || c.is_control())
        && (u.starts_with("https://") || u.starts_with("http://") || u.starts_with("ssh://") || (u.starts_with("git@") && u.contains(':')))
}

#[tauri::command]
pub async fn git_add_remote(state: State<'_, ProjectState>, url: String) -> Result<(), String> {
    let dir = project_dir(&state)?;
    let url = url.trim().to_string();
    if !valid_remote_url(&url) {
        return Err("That doesn't look like a repository URL (it should start with https://).".into());
    }
    blocking(move || {
        if run(&dir, &["remote", "get-url", "origin"]).is_ok() {
            return Err("This repository already has a remote called origin.".into());
        }
        run(&dir, &["remote", "add", "origin", &url]).map(|_| ())
    })
    .await
}

// ── GitHub CLI (optional fast path) ──────────────────────────────────────────

fn gh(dir: &Path) -> Command {
    let mut c = Command::new("gh");
    hide_window(&mut c);
    c.current_dir(dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .env("GH_PROMPT_DISABLED", "1")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("NO_COLOR", "1");
    c
}

/// True when the GitHub CLI is installed and signed in.
#[tauri::command]
pub async fn git_gh_ready(state: State<'_, ProjectState>) -> Result<bool, String> {
    let dir = project_dir(&state)?;
    blocking(move || {
        let mut c = gh(&dir);
        c.args(["auth", "status"]);
        Ok(c.output().map(|o| o.status.success()).unwrap_or(false))
    })
    .await
}

pub fn valid_repo_name(name: &str) -> bool {
    !name.is_empty() && name.len() <= 100 && !name.starts_with('-') && name.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c))
}

/// `gh repo create <name> --source . --remote origin --push`. Returns the repository URL.
#[tauri::command]
pub async fn git_gh_create(state: State<'_, ProjectState>, name: String, private: bool) -> Result<String, String> {
    let dir = project_dir(&state)?;
    if !valid_repo_name(&name) {
        return Err("Use only letters, numbers, - _ and . in the repository name.".into());
    }
    blocking(move || {
        let mut c = gh(&dir);
        c.args(["repo", "create", &name, if private { "--private" } else { "--public" }, "--source", ".", "--remote", "origin", "--push"]);
        let out = c.output().map_err(|e| format!("Couldn't run the GitHub CLI: {e}"))?;
        if !out.status.success() {
            return Err(friendly(&String::from_utf8_lossy(&out.stderr), &String::from_utf8_lossy(&out.stdout)));
        }
        let text = String::from_utf8_lossy(&out.stdout).to_string() + &String::from_utf8_lossy(&out.stderr);
        Ok(text.split_whitespace().find(|w| w.starts_with("https://github.com/")).unwrap_or("").to_string())
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_branch_headers() {
        let raw = b"# branch.oid 1234567890abcdef\0# branch.head main\0# branch.upstream origin/main\0# branch.ab +2 -3\0";
        let p = parse_status(raw);
        assert_eq!(p.oid.as_deref(), Some("1234567890abcdef"));
        assert_eq!(p.branch.as_deref(), Some("main"));
        assert_eq!(p.upstream.as_deref(), Some("origin/main"));
        assert_eq!((p.ahead, p.behind), (2, 3));
        assert!(p.files.is_empty());
    }

    #[test]
    fn parses_initial_and_detached() {
        let p = parse_status(b"# branch.oid (initial)\0# branch.head (detached)\0");
        assert_eq!(p.oid, None);
        assert_eq!(p.branch, None);
    }

    #[test]
    fn parses_changes_renames_conflicts_untracked() {
        let mut raw: Vec<u8> = Vec::new();
        raw.extend_from_slice(b"# branch.oid abc\0# branch.head dev\0");
        raw.extend_from_slice(b"1 .M N... 100644 100644 100644 aaa bbb src/my file.vi\0");
        raw.extend_from_slice(b"1 A. N... 000000 100644 100644 000 ccc new.vi\0");
        raw.extend_from_slice(b"2 R. N... 100644 100644 100644 ddd ddd R100 screens/after.vi\0screens/before.vi\0");
        raw.extend_from_slice(b"u UU N... 100644 100644 100644 100644 e1 e2 e3 both.vi\0");
        raw.extend_from_slice(b"? notes/caf\xc3\xa9 \xe2\x9c\x93.md\0");
        raw.extend_from_slice(b"! ignored.log\0");
        let p = parse_status(&raw);
        assert_eq!(p.branch.as_deref(), Some("dev"));
        assert_eq!(p.files.len(), 5);
        assert_eq!(p.files[0], Change { path: "src/my file.vi".into(), orig_path: None, x: ".".into(), y: "M".into(), conflict: false });
        assert_eq!(p.files[1].x, "A");
        assert_eq!(p.files[2].path, "screens/after.vi");
        assert_eq!(p.files[2].orig_path.as_deref(), Some("screens/before.vi"));
        assert_eq!(p.files[2].x, "R");
        assert!(p.files[3].conflict);
        assert_eq!(p.files[3].path, "both.vi");
        assert_eq!(p.files[4].path, "notes/café ✓.md");
        assert_eq!(p.files[4].x, "?");
    }

    #[test]
    fn rename_with_spaces_does_not_shift_tokens() {
        let raw = b"2 RM N... 100644 100644 100644 a b R087 a b c.vi\0old name.vi\0? z.vi\0";
        let p = parse_status(raw);
        assert_eq!(p.files.len(), 2);
        assert_eq!(p.files[0].path, "a b c.vi");
        assert_eq!(p.files[0].orig_path.as_deref(), Some("old name.vi"));
        assert_eq!(p.files[0].y, "M");
        assert_eq!(p.files[1].path, "z.vi");
    }

    #[test]
    fn parses_log() {
        let raw = "abc123\u{1f}abc\u{1f}First: hello\u{1f}Ada\u{1f}1700000000\u{1e}\ndef456\u{1f}def\u{1f}Second\u{1f}Bob\u{1f}1700000100\u{1e}\n";
        let l = parse_log(raw);
        assert_eq!(l.len(), 2);
        assert_eq!(l[0].subject, "First: hello");
        assert_eq!(l[1].author, "Bob");
        assert_eq!(l[1].time, 1700000100);
    }

    #[test]
    fn parses_branches() {
        let raw = "*\0refs/heads/main\0main\0origin/main\n \0refs/heads/dev\0dev\0\n \0refs/remotes/origin/HEAD\0origin/HEAD\0\n \0refs/remotes/origin/main\0origin/main\0\n";
        let b = parse_branches(raw);
        assert_eq!(b.len(), 3);
        assert!(b[0].current && !b[0].remote);
        assert_eq!(b[0].upstream.as_deref(), Some("origin/main"));
        assert_eq!(b[2].name, "origin/main");
        assert!(b[2].remote);
    }

    #[test]
    fn friendly_messages() {
        assert!(friendly("fatal: Authentication failed for 'https://github.com/a/b.git/'", "").contains("sign in"));
        assert!(friendly("fatal: could not read Username for 'https://github.com': terminal prompts disabled", "").contains("sign in"));
        assert!(friendly("error: src refspec main does not match any", "").contains("make a commit"));
        assert!(friendly(" ! [rejected]        main -> main (fetch first)", "").contains("Pull first"));
        assert_eq!(friendly("fatal: something odd\nhint: ignore me", ""), "something odd");
    }

    #[test]
    fn validates_urls_and_names() {
        assert!(valid_remote_url("https://github.com/me/app.git"));
        assert!(valid_remote_url("git@github.com:me/app.git"));
        assert!(!valid_remote_url("--upload-pack=evil"));
        assert!(!valid_remote_url("https://x y"));
        assert!(!valid_remote_url("file:///c/x"));
        assert!(valid_repo_name("my-app.v2"));
        assert!(!valid_repo_name("-x"));
        assert!(!valid_repo_name("a/b"));
    }

    #[test]
    fn picks_mingit_asset() {
        let rel = serde_json::json!({"assets": [
            {"name": "MinGit-2.56.1.2-busybox-64-bit.zip", "browser_download_url": "https://github.com/git-for-windows/git/releases/download/v/MinGit-2.56.1.2-busybox-64-bit.zip"},
            {"name": "PortableGit-2.56.1.2-64-bit.7z.exe", "browser_download_url": "https://github.com/git-for-windows/git/releases/download/v/PortableGit-2.56.1.2-64-bit.7z.exe"},
            {"name": "MinGit-2.56.1.2-64-bit.zip", "browser_download_url": "https://github.com/git-for-windows/git/releases/download/v/MinGit-2.56.1.2-64-bit.zip", "digest": "sha256:ABC"}
        ]});
        let (name, _, sha) = pick_mingit(&rel, "-64-bit.zip").unwrap();
        assert_eq!(name, "MinGit-2.56.1.2-64-bit.zip");
        assert_eq!(sha.as_deref(), Some("abc"));
    }

    /// Against the real git (skipped when it isn't installed): the same calls the commands make.
    #[test]
    fn real_repo_roundtrip() {
        if git_version().is_none() {
            return;
        }
        let dir = std::env::temp_dir().join(format!("vi-git-real-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("screens")).unwrap();
        let dir = PathBuf::from(display_path(&canonical(&dir).unwrap()));
        assert!(!status_of(&dir).unwrap().repo);
        run(&dir, &["init", "-q", "-b", "main"]).unwrap();
        ensure_gitignore(&dir).unwrap();
        run(&dir, &["config", "user.name", "Test"]).unwrap();
        run(&dir, &["config", "user.email", "t@example.com"]).unwrap();
        fs::write(dir.join("main.vi"), "a\nb\n").unwrap();
        fs::write(dir.join("screens/my home.vi"), "x\n").unwrap();
        let st = status_of(&dir).unwrap();
        assert!(st.repo);
        assert_eq!(st.parsed.branch.as_deref(), Some("main"));
        assert_eq!(st.parsed.oid, None);
        assert!(st.parsed.files.iter().any(|f| f.path == "screens/my home.vi" && f.x == "?"));

        // Stage one file, unstage it again before the first commit.
        let p = checked_paths(&dir, &["main.vi".to_string()]).unwrap();
        run_paths(&dir, &["add", "-A"], &p).unwrap();
        assert!(status_of(&dir).unwrap().parsed.files.iter().any(|f| f.path == "main.vi" && f.x == "A"));
        run_paths(&dir, &["rm", "--cached", "-r", "-q", "--ignore-unmatch"], &p).unwrap();
        assert!(status_of(&dir).unwrap().parsed.files.iter().any(|f| f.path == "main.vi" && f.x == "?"));
        assert!(checked_paths(&dir, &["../outside".to_string()]).is_err());
        assert!(checked_paths(&dir, &["--force".to_string()]).is_err());

        // Smart commit (everything).
        run(&dir, &["add", "-A"]).unwrap();
        run(&dir, &["commit", "-q", "-m", "First commit\n\nbody"]).unwrap();
        assert!(has_head(&dir));
        let log = parse_log(&run(&dir, &["log", "-n", "30", LOG_FORMAT]).unwrap());
        assert_eq!(log.len(), 1);
        assert_eq!(log[0].subject, "First commit");

        // Modify, stage, modify again: staged + unstaged on one file.
        fs::write(dir.join("main.vi"), "a\nB\n").unwrap();
        run_paths(&dir, &["add", "-A"], &p).unwrap();
        fs::write(dir.join("main.vi"), "a\nB\nc\n").unwrap();
        let f = status_of(&dir).unwrap().parsed.files.into_iter().find(|f| f.path == "main.vi").unwrap();
        assert_eq!((f.x.as_str(), f.y.as_str()), ("M", "M"));
        let mut c = git(&dir);
        c.args(["cat-file", "blob", "HEAD:main.vi"]);
        assert_eq!(String::from_utf8_lossy(&exec(c).unwrap().stdout).replace("\r\n", "\n"), "a\nb\n");
        let mut c = git(&dir);
        c.args(["cat-file", "blob", ":main.vi"]);
        assert_eq!(String::from_utf8_lossy(&exec(c).unwrap().stdout).replace("\r\n", "\n"), "a\nB\n");
        // Discard the working-tree change: back to the staged text.
        run_paths(&dir, &["checkout", "-q"], &p).unwrap();
        assert_eq!(fs::read_to_string(dir.join("main.vi")).unwrap().replace("\r\n", "\n"), "a\nB\n");
        // Unstage with a HEAD.
        run_paths(&dir, &["reset", "-q", "HEAD"], &p).unwrap();
        let f = status_of(&dir).unwrap().parsed.files.into_iter().find(|f| f.path == "main.vi").unwrap();
        assert_eq!((f.x.as_str(), f.y.as_str()), (".", "M"));

        // Rename shows as R with the old path once staged.
        fs::rename(dir.join("screens/my home.vi"), dir.join("screens/start.vi")).unwrap();
        run(&dir, &["add", "-A"]).unwrap();
        let st = status_of(&dir).unwrap();
        let r = st.parsed.files.iter().find(|f| f.x == "R").unwrap();
        assert_eq!(r.path, "screens/start.vi");
        assert_eq!(r.orig_path.as_deref(), Some("screens/my home.vi"));
        run(&dir, &["commit", "-q", "-m", "Second"]).unwrap();

        // Branches.
        check_branch_name(&dir, "feature/x").unwrap();
        assert!(check_branch_name(&dir, "bad..name").is_err());
        assert!(check_branch_name(&dir, "-x").is_err());
        run(&dir, &["switch", "-q", "-c", "feature/x"]).unwrap();
        let b = parse_branches(&run(&dir, &["for-each-ref", "--format=%(HEAD)%00%(refname)%00%(refname:short)%00%(upstream:short)", "refs/heads", "refs/remotes"]).unwrap());
        assert!(b.iter().any(|x| x.name == "feature/x" && x.current));
        assert!(b.iter().any(|x| x.name == "main" && !x.current));
        assert_eq!(status_of(&dir).unwrap().parsed.branch.as_deref(), Some("feature/x"));

        // Push to a local bare "remote": upstream + ahead/behind.
        let bare = dir.with_extension("remote.git");
        let _ = fs::remove_dir_all(&bare);
        run(&dir, &["init", "-q", "--bare", &display_path(&bare)]).unwrap();
        run(&dir, &["remote", "add", "origin", &display_path(&bare)]).unwrap();
        run(&dir, &["push", "-q", "-u", "origin", "feature/x"]).unwrap();
        let st = status_of(&dir).unwrap();
        assert_eq!(st.parsed.upstream.as_deref(), Some("origin/feature/x"));
        assert_eq!(st.remote.as_deref(), Some("origin"));
        fs::write(dir.join("main.vi"), "z\n").unwrap();
        run(&dir, &["commit", "-q", "-am", "Third"]).unwrap();
        assert_eq!(status_of(&dir).unwrap().parsed.ahead, 1);

        let _ = fs::remove_dir_all(&dir);
        let _ = fs::remove_dir_all(&bare);
    }

    #[test]
    fn gitignore_appends_only_missing() {
        let dir = std::env::temp_dir().join(format!("vi-git-test-{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        fs::write(dir.join(".gitignore"), ".vi/\nnode_modules").unwrap();
        ensure_gitignore(&dir).unwrap();
        let t = fs::read_to_string(dir.join(".gitignore")).unwrap();
        assert_eq!(t.matches(".vi/").count(), 1);
        assert_eq!(t.matches("node_modules").count(), 1);
        assert!(t.contains(".expo/"));
        let _ = fs::remove_dir_all(&dir);
    }
}
