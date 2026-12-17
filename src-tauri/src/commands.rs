use crate::auth::{clear_webview_cookies, open_login_window};
use crate::leetcode::{fetch_progress_http, SyncError};
use crate::models::{AuthState, CachedProgress, LeetCodeSession, ProblemSet};
use crate::storage::{save_cache, CredentialStore};
use crate::webview_sync::fetch_progress_via_webview;
use chrono::Utc;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_opener::OpenerExt;

pub struct AppState {
    pub problemset: ProblemSet,
    pub credentials: Arc<dyn CredentialStore>,
    pub cache_path: PathBuf,
    pub cache: Mutex<CachedProgress>,
    pub session_expired: Mutex<bool>,
}

pub fn build_problem_url(slug: &str) -> Result<String, String> {
    let trimmed = slug.trim();
    if trimmed.is_empty()
        || !trimmed
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
    {
        return Err(format!("invalid problem slug: {slug}"));
    }
    Ok(format!("https://leetcode.com/problems/{trimmed}/"))
}

fn current_auth_state(state: &AppState) -> AuthState {
    let has_session = state.credentials.load().is_some();
    let cache = state.cache.lock().unwrap();
    let expired = *state.session_expired.lock().unwrap();
    AuthState {
        signed_in: has_session && !expired,
        username: cache.username.clone(),
        session_expired: expired,
        last_synced_at: cache.last_synced_at.clone(),
    }
}

#[tauri::command]
pub fn get_problemset(state: State<'_, AppState>) -> Result<ProblemSet, String> {
    Ok(state.problemset.clone())
}

#[tauri::command]
pub fn get_cached_progress(state: State<'_, AppState>) -> Result<CachedProgress, String> {
    Ok(state.cache.lock().unwrap().clone())
}

#[tauri::command]
pub fn get_auth_state(state: State<'_, AppState>) -> Result<AuthState, String> {
    Ok(current_auth_state(&state))
}

#[tauri::command]
pub fn start_login(app: AppHandle) -> Result<(), String> {
    open_login_window(app)
}

#[tauri::command]
pub async fn import_manual_session(
    app: AppHandle,
    state: State<'_, AppState>,
    leetcode_session: String,
    csrftoken: Option<String>,
) -> Result<AuthState, String> {
    let trimmed = leetcode_session.trim().to_string();
    if trimmed.is_empty() {
        return Err("LEETCODE_SESSION cannot be empty".to_string());
    }
    let session = LeetCodeSession {
        leetcode_session: trimmed,
        csrftoken: csrftoken
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty()),
        cf_clearance: None,
    };

    let parsed = match fetch_progress_http(&session).await {
        Ok(p) => p,
        Err(SyncError::CloudflareChallenge) => {
            fetch_progress_via_webview(&app, Some(&session))
                .await
                .map_err(|e| e.to_string())?
        }
        Err(e) => return Err(e.to_string()),
    };

    state.credentials.save(&session)?;
    let now = Utc::now().to_rfc3339();
    let updated_cache = CachedProgress {
        username: Some(parsed.username),
        last_synced_at: Some(now),
        statuses: parsed.statuses,
    };
    save_cache(&state.cache_path, &updated_cache)?;
    *state.cache.lock().unwrap() = updated_cache.clone();
    *state.session_expired.lock().unwrap() = false;

    let auth = current_auth_state(&state);
    let _ = app.emit("auth-changed", &auth);
    let _ = app.emit("progress-updated", &updated_cache);
    Ok(auth)
}

#[tauri::command]
pub fn sign_out(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    // Finish the rest of the sign-out even if this fails, so the UI and cookies
    // match what is actually left, then report the failure.
    let cleared = state.credentials.clear();
    clear_webview_cookies(&app);
    *state.session_expired.lock().unwrap() = false;
    {
        let mut cache = state.cache.lock().unwrap();
        cache.username = None;
        cache.last_synced_at = None;
        cache.statuses.clear();
        let _ = save_cache(&state.cache_path, &cache);
    }
    let auth = current_auth_state(&state);
    let _ = app.emit("auth-changed", &auth);
    let _ = app.emit("progress-updated", state.cache.lock().unwrap().clone());
    cleared
}

#[tauri::command]
pub async fn sync_progress(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<CachedProgress, String> {
    let Some(session) = state.credentials.load() else {
        return Err("Not signed in to LeetCode".to_string());
    };

    let parsed = match fetch_progress_http(&session).await {
        Ok(p) => Ok(p),
        Err(SyncError::CloudflareChallenge) => {
            fetch_progress_via_webview(&app, Some(&session)).await
        }
        Err(e) => Err(e),
    };

    match parsed {
        Ok(data) => {
            let now = Utc::now().to_rfc3339();
            let updated_cache = CachedProgress {
                username: Some(data.username),
                last_synced_at: Some(now),
                statuses: data.statuses,
            };
            save_cache(&state.cache_path, &updated_cache)?;
            *state.cache.lock().unwrap() = updated_cache.clone();
            *state.session_expired.lock().unwrap() = false;

            let auth = current_auth_state(&state);
            let _ = app.emit("auth-changed", &auth);
            let _ = app.emit("progress-updated", &updated_cache);
            Ok(updated_cache)
        }
        Err(SyncError::Unauthenticated) => {
            *state.session_expired.lock().unwrap() = true;
            let auth = current_auth_state(&state);
            let _ = app.emit("auth-changed", &auth);
            Err("LeetCode session expired. Please sign in again.".to_string())
        }
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn open_problem_url(app: AppHandle, slug: String) -> Result<(), String> {
    let url = build_problem_url(&slug)?;
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| format!("failed to open browser: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_problem_url_accepts_valid_slugs() {
        assert_eq!(
            build_problem_url("two-sum").unwrap(),
            "https://leetcode.com/problems/two-sum/"
        );
        assert_eq!(
            build_problem_url("3sum-closest").unwrap(),
            "https://leetcode.com/problems/3sum-closest/"
        );
    }

    #[test]
    fn build_problem_url_rejects_invalid_or_injection_slugs() {
        assert!(build_problem_url("").is_err());
        assert!(build_problem_url("../evil").is_err());
        assert!(build_problem_url("https://evil.com").is_err());
        assert!(build_problem_url("two sum").is_err());
    }
}
