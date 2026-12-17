use crate::commands::AppState;
use crate::leetcode::{fetch_progress_http, SyncError, DESKTOP_USER_AGENT};
use crate::models::{AuthState, CachedProgress, LeetCodeSession};
use crate::storage::save_cache;
use crate::webview_sync::fetch_progress_via_webview;
use chrono::Utc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use url::Url;

pub const LOGIN_WINDOW_LABEL: &str = "leetcode-login";
pub const LEETCODE_ORIGIN: &str = "https://leetcode.com";
pub const LEETCODE_LOGIN_URL: &str = "https://leetcode.com/accounts/login/";

pub fn extract_session_from_cookies(cookies: &[(String, String)]) -> Option<LeetCodeSession> {
    let mut leetcode_session: Option<String> = None;
    let mut csrftoken: Option<String> = None;
    let mut cf_clearance: Option<String> = None;

    for (name, value) in cookies {
        let trimmed = value.trim();
        if trimmed.is_empty() {
            continue;
        }
        match name.as_str() {
            "LEETCODE_SESSION" => leetcode_session = Some(trimmed.to_string()),
            "csrftoken" => csrftoken = Some(trimmed.to_string()),
            "cf_clearance" => cf_clearance = Some(trimmed.to_string()),
            _ => {}
        }
    }

    leetcode_session.map(|sess| LeetCodeSession {
        leetcode_session: sess,
        csrftoken,
        cf_clearance,
    })
}

pub fn open_login_window(app: AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window(LOGIN_WINDOW_LABEL) {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    let login_url = Url::parse(LEETCODE_LOGIN_URL).map_err(|e| e.to_string())?;
    let window = WebviewWindowBuilder::new(&app, LOGIN_WINDOW_LABEL, WebviewUrl::External(login_url))
        .title("Sign in to LeetCode")
        .inner_size(960.0, 720.0)
        .user_agent(DESKTOP_USER_AGENT)
        .build()
        .map_err(|e| format!("failed to open login window: {e}"))?;

    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let origin = Url::parse(LEETCODE_ORIGIN).expect("valid origin URL");
        loop {
            tokio::time::sleep(Duration::from_secs(1)).await;

            let Some(win) = app_handle.get_webview_window(LOGIN_WINDOW_LABEL) else {
                break;
            };

            let Ok(raw_cookies) = win.cookies_for_url(origin.clone()) else {
                continue;
            };
            let pairs: Vec<(String, String)> = raw_cookies
                .into_iter()
                .map(|c| (c.name().to_string(), c.value().to_string()))
                .collect();

            let Some(session) = extract_session_from_cookies(&pairs) else {
                continue;
            };

            // Verify session & perform initial sync
            let parsed = match fetch_progress_http(&session).await {
                Ok(p) => Ok(p),
                Err(SyncError::CloudflareChallenge) => {
                    fetch_progress_via_webview(&app_handle).await
                }
                Err(e) => Err(e),
            };

            match parsed {
                Ok(sync_data) => {
                    let state = app_handle.state::<AppState>();
                    let _ = state.credentials.save(&session);
                    let now = Utc::now().to_rfc3339();
                    let updated_cache = CachedProgress {
                        username: Some(sync_data.username.clone()),
                        last_synced_at: Some(now.clone()),
                        statuses: sync_data.statuses,
                    };
                    let _ = save_cache(&state.cache_path, &updated_cache);
                    {
                        let mut cache_guard = state.cache.lock().unwrap();
                        *cache_guard = updated_cache.clone();
                    }
                    {
                        let mut expired_guard = state.session_expired.lock().unwrap();
                        *expired_guard = false;
                    }
                    let auth_state = AuthState {
                        signed_in: true,
                        username: Some(sync_data.username),
                        session_expired: false,
                        last_synced_at: Some(now),
                    };
                    let _ = app_handle.emit("auth-changed", &auth_state);
                    let _ = app_handle.emit("progress-updated", &updated_cache);
                    let _ = window.close();
                    break;
                }
                Err(SyncError::Unauthenticated) => {
                    // Stale cookie before login finished; keep polling
                    continue;
                }
                Err(_) => {
                    // Keep polling until user completes or closes window
                    continue;
                }
            }
        }
    });

    Ok(())
}

pub fn clear_webview_cookies(app: &AppHandle) {
    if let Some(win) = app.get_webview_window(LOGIN_WINDOW_LABEL) {
        let _ = win.clear_all_browsing_data();
        let _ = win.close();
    }
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.clear_all_browsing_data();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_session_returns_none_when_missing_or_empty() {
        let empty: Vec<(String, String)> = vec![];
        assert!(extract_session_from_cookies(&empty).is_none());

        let blank = vec![("LEETCODE_SESSION".to_string(), "   ".to_string())];
        assert!(extract_session_from_cookies(&blank).is_none());
    }

    #[test]
    fn extract_session_captures_required_and_optional_cookies() {
        let cookies = vec![
            ("csrftoken".to_string(), "csrf-val".to_string()),
            ("LEETCODE_SESSION".to_string(), "sess-val".to_string()),
            ("cf_clearance".to_string(), "cf-val".to_string()),
        ];
        let session = extract_session_from_cookies(&cookies).unwrap();
        assert_eq!(session.leetcode_session, "sess-val");
        assert_eq!(session.csrftoken.as_deref(), Some("csrf-val"));
        assert_eq!(session.cf_clearance.as_deref(), Some("cf-val"));
    }
}
