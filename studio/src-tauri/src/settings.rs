//! Small JSON blobs stored in the app config dir (settings, learn progress).
//! Only fixed names are allowed, so the frontend can't write arbitrary files.

use std::fs;
use tauri::{AppHandle, Manager};

const ALLOWED: &[&str] = &["settings", "learn", "session", "backup", "keybindings"];

fn file(app: &AppHandle, name: &str) -> Result<std::path::PathBuf, String> {
    if !ALLOWED.contains(&name) {
        return Err(format!("Unknown config '{name}'"));
    }
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{name}.json")))
}

/// Returns the stored JSON text, or null when nothing is stored yet.
#[tauri::command]
pub fn config_load(app: AppHandle, name: String) -> Result<Option<String>, String> {
    let f = file(&app, &name)?;
    Ok(fs::read_to_string(f).ok())
}

#[tauri::command]
pub fn config_save(app: AppHandle, name: String, json: String) -> Result<(), String> {
    serde_json::from_str::<serde_json::Value>(&json).map_err(|e| format!("Invalid JSON: {e}"))?;
    let f = file(&app, &name)?;
    fs::write(f, json).map_err(|e| e.to_string())
}
