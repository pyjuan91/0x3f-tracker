pub mod auth;
pub mod commands;
pub mod leetcode;
pub mod models;
pub mod storage;
pub mod webview_sync;

use crate::commands::AppState;
use crate::models::ProblemSet;
use crate::storage::{load_cache, KeyringCredentialStore};
use std::sync::{Arc, Mutex};
use tauri::Manager;

const BUNDLED_PROBLEMSET: &str = include_str!("../resources/problemset.json");

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let problemset: ProblemSet = serde_json::from_str(BUNDLED_PROBLEMSET)
                .expect("bundled problemset.json must be valid");
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app_data_dir");
            let cache_path = app_data_dir.join("cache.json");
            let creds_fallback = app_data_dir.join("credentials.json");
            let initial_cache = load_cache(&cache_path);

            let state = AppState {
                problemset,
                credentials: Arc::new(KeyringCredentialStore::new(creds_fallback)),
                cache_path,
                cache: Mutex::new(initial_cache),
                session_expired: Mutex::new(false),
            };
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_problemset,
            commands::get_cached_progress,
            commands::get_auth_state,
            commands::start_login,
            commands::import_manual_session,
            commands::sign_out,
            commands::sync_progress,
            commands::open_problem_url,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
