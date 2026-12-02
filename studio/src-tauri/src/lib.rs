mod ai;
mod build;
mod git;
mod node;
mod preview;
mod project;
mod settings;
mod terminal;
mod workspace;

use tauri::{Emitter, Manager, RunEvent};

/// Paths passed on the command line (`vistudio <folder|file>`), absolute.
fn cli_paths(args: &[String], cwd: &str) -> Vec<String> {
    args.iter()
        .skip(1)
        .filter(|a| !a.starts_with('-'))
        .map(|a| {
            let p = std::path::Path::new(a);
            if p.is_absolute() { p.to_path_buf() } else { std::path::Path::new(cwd).join(p) }
        })
        .filter(|p| p.exists())
        .map(|p| project::display_path(&p))
        .collect()
}

#[tauri::command]
fn startup_paths() -> Vec<String> {
    let args: Vec<String> = std::env::args().collect();
    let cwd = std::env::current_dir().map(|d| d.to_string_lossy().to_string()).unwrap_or_default();
    cli_paths(&args, &cwd)
}

/// Whether a path from the OS (command line, drop, Open dialog) is a folder.
/// Only reveals "is a folder / isn't"; never reads contents.
#[tauri::command]
fn path_is_dir(path: String) -> bool {
    std::path::Path::new(&path).is_dir()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        // Must be first: a second launch focuses this window and forwards its paths.
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
            let _ = app.emit("app://open-paths", cli_paths(&args, &cwd));
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(project::ProjectState::default())
        .manage(preview::PreviewState::default())
        .manage(terminal::TermState::default())
        .manage(workspace::WatchState::default())
        .manage(ai::AiState::default())
        .setup(|app| {
            // Studio's own Node.js (downloaded when the computer has none) goes first on PATH.
            node::activate(app.handle());
            // Same for Studio's own Git (MinGit, downloaded when Windows has no git).
            git::activate(app.handle());
            // Size the frameless window to 92% of the monitor, centred (wibro behaviour).
            if let Some(win) = app.get_webview_window("main") {
                if let Some(monitor) = win.current_monitor().ok().flatten() {
                    let size = monitor.size();
                    let scale = monitor.scale_factor();
                    let lw = (size.width as f64 / scale * 0.92).round();
                    let lh = (size.height as f64 / scale * 0.92).round();
                    let lx = ((size.width as f64 / scale - lw) / 2.0).round();
                    let ly = ((size.height as f64 / scale - lh) / 2.0).round();
                    let _ = win.set_size(tauri::LogicalSize::new(lw, lh));
                    let _ = win.set_position(tauri::LogicalPosition::new(lx, ly));
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            startup_paths,
            path_is_dir,
            project::project_open,
            project::project_create,
            project::project_init,
            project::project_close,
            project::recent_list,
            project::recent_remove,
            project::fs_list,
            project::fs_read,
            project::fs_write,
            project::fs_create,
            project::fs_rename,
            project::fs_delete,
            project::fs_search,
            workspace::ws_list_dir,
            workspace::ws_all_files,
            workspace::ws_info,
            workspace::ws_read_data_url,
            workspace::ws_transfer,
            workspace::ws_import,
            workspace::ws_delete_permanent,
            workspace::ws_abs_path,
            workspace::ws_watch,
            workspace::ws_unwatch,
            workspace::ws_export_expo,
            build::build_prepare,
            ai::ai_hardware,
            ai::ai_hf_files,
            ai::ai_runtime_release,
            ai::ai_download,
            ai::ai_cancel,
            ai::ai_status,
            ai::ai_install_runtime,
            ai::ai_delete_model,
            ai::ai_start,
            ai::ai_stop,
            ai::ai_server_log,
            git::git_info,
            git::git_download,
            git::git_status,
            git::git_init,
            git::git_stage,
            git::git_unstage,
            git::git_discard,
            git::git_identity,
            git::git_set_identity,
            git::git_commit,
            git::git_log,
            git::git_branches,
            git::git_checkout,
            git::git_show,
            git::git_fetch,
            git::git_pull,
            git::git_push,
            git::git_add_remote,
            git::git_gh_ready,
            git::git_gh_create,
            preview::preview_start,
            preview::preview_stop,
            preview::preview_status,
            preview::preview_tunnel,
            preview::preview_write,
            preview::check_node,
            settings::config_load,
            settings::config_save,
            terminal::term_shells,
            terminal::term_spawn,
            terminal::term_write,
            terminal::term_resize,
            terminal::term_kill,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Vi Studio");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            handle.state::<preview::PreviewState>().stop_all();
            handle.state::<terminal::TermState>().kill_all();
            handle.state::<ai::AiState>().stop_all();
        }
    });
}
