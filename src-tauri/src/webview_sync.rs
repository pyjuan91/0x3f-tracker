use crate::leetcode::{ParsedSync, SyncError};
use crate::models::{LeetCodeSession, SolveStatus};
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::webview::Cookie;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tokio::sync::oneshot;
use url::Url;

const SYNC_WINDOW_LABEL: &str = "leetcode-sync";
const SYNC_URL: &str = "https://leetcode.com/problemset/";

const SYNC_INIT_SCRIPT: &str = r#"
(function() {
  if (window.__OX3F_SYNC_STARTED__) return;
  window.__OX3F_SYNC_STARTED__ = true;

  function sendChunked(payloadStr) {
    const chunkSize = 6000;
    const total = Math.max(1, Math.ceil(payloadStr.length / chunkSize));
    document.title = "__OX3F_START__:" + total;
    let i = 0;
    function next() {
      if (i >= total) {
        document.title = "__OX3F_END__";
        return;
      }
      document.title = "__OX3F_CHUNK__:" + i + ":" + payloadStr.slice(i * chunkSize, (i + 1) * chunkSize);
      i++;
      setTimeout(next, 5);
    }
    setTimeout(next, 5);
  }

  async function runSync() {
    if (document.title && document.title.includes("Just a moment")) {
      document.title = "__OX3F_CF__";
      setTimeout(runSync, 2000);
      return;
    }
    try {
      const res = await fetch("/api/problems/all/", { credentials: "include" });
      if (res.status === 403 || res.status === 503) {
        document.title = "__OX3F_CF__";
        setTimeout(runSync, 2500);
        return;
      }
      const text = await res.text();
      const trimmed = text.trimStart();
      if (trimmed.startsWith("<") || trimmed.includes("Just a moment") || trimmed.includes("cf-challenge")) {
        document.title = "__OX3F_CF__";
        setTimeout(runSync, 2500);
        return;
      }
      const data = JSON.parse(text);
      const user = (data && data.user_name) ? String(data.user_name).trim() : "";
      if (!user) {
        document.title = "__OX3F_UNAUTH__";
        return;
      }
      const pairs = [];
      for (const p of (data.stat_status_pairs || [])) {
        if (p && p.stat && p.stat.question__title_slug && (p.status === "ac" || p.status === "notac")) {
          pairs.push([p.stat.question__title_slug, p.status]);
        }
      }
      sendChunked(JSON.stringify({ user_name: user, pairs }));
    } catch (e) {
      document.title = "__OX3F_ERR__:" + String(e);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(runSync, 500));
  } else {
    setTimeout(runSync, 500);
  }
})();
"#;

#[derive(Deserialize)]
struct CompactPayload {
    user_name: String,
    pairs: Vec<(String, String)>,
}

struct ChunkCollector {
    expected: usize,
    chunks: Vec<Option<String>>,
    sender: Option<oneshot::Sender<Result<ParsedSync, SyncError>>>,
}

pub fn build_session_cookies(session: &LeetCodeSession) -> Vec<Cookie<'static>> {
    let mut out = Vec::new();
    let mut sess = Cookie::new(
        "LEETCODE_SESSION".to_string(),
        session.leetcode_session.clone(),
    );
    sess.set_domain(".leetcode.com");
    sess.set_path("/");
    sess.set_secure(true);
    sess.set_http_only(true);
    out.push(sess);

    if let Some(csrf) = session.csrftoken.as_deref().filter(|s| !s.is_empty()) {
        let mut c = Cookie::new("csrftoken".to_string(), csrf.to_string());
        c.set_domain(".leetcode.com");
        c.set_path("/");
        c.set_secure(true);
        out.push(c);
    }

    if let Some(cf) = session.cf_clearance.as_deref().filter(|s| !s.is_empty()) {
        let mut c = Cookie::new("cf_clearance".to_string(), cf.to_string());
        c.set_domain(".leetcode.com");
        c.set_path("/");
        c.set_secure(true);
        c.set_http_only(true);
        out.push(c);
    }

    out
}

pub fn reassemble_chunks(
    expected: usize,
    chunks: &[Option<String>],
) -> Result<ParsedSync, SyncError> {
    if expected == 0 || chunks.len() != expected || chunks.iter().any(Option::is_none) {
        return Err(SyncError::Parse(
            "incomplete chunked sync payload from webview".to_string(),
        ));
    }

    let joined: String = chunks
        .iter()
        .filter_map(|c| c.as_deref())
        .collect();
    let payload: CompactPayload =
        serde_json::from_str(&joined).map_err(|e| SyncError::Parse(e.to_string()))?;

    let mut statuses = HashMap::new();
    for (slug, st) in payload.pairs {
        match st.as_str() {
            "ac" => {
                statuses.insert(slug, SolveStatus::Ac);
            }
            "notac" => {
                statuses.insert(slug, SolveStatus::NotAc);
            }
            _ => {}
        }
    }

    Ok(ParsedSync {
        username: payload.user_name,
        statuses,
    })
}

pub async fn fetch_progress_via_webview(
    app: &AppHandle,
    session: Option<&LeetCodeSession>,
) -> Result<ParsedSync, SyncError> {
    if let Some(existing) = app.get_webview_window(SYNC_WINDOW_LABEL) {
        let _ = existing.close();
    }

    let (tx, rx) = oneshot::channel::<Result<ParsedSync, SyncError>>();
    let collector = Arc::new(Mutex::new(ChunkCollector {
        expected: 0,
        chunks: Vec::new(),
        sender: Some(tx),
    }));

    let sync_url = Url::parse(SYNC_URL).map_err(|e| SyncError::Network(e.to_string()))?;
    let collector_clone = Arc::clone(&collector);

    let window = WebviewWindowBuilder::new(app, SYNC_WINDOW_LABEL, WebviewUrl::External(sync_url.clone()))
        .title("LeetCode Verification")
        .inner_size(900.0, 680.0)
        .visible(false)
        // Keep the engine's real user agent: Cloudflare rejects a mismatched one.
        .initialization_script(SYNC_INIT_SCRIPT)
        .on_document_title_changed(move |win, title| {
            if title == "__OX3F_CF__" {
                let _ = win.show();
                let _ = win.set_focus();
                return;
            }
            if title == "__OX3F_UNAUTH__" {
                if let Some(sender) = collector_clone.lock().unwrap().sender.take() {
                    let _ = sender.send(Err(SyncError::Unauthenticated));
                }
                let _ = win.close();
                return;
            }
            if let Some(err_msg) = title.strip_prefix("__OX3F_ERR__:") {
                if let Some(sender) = collector_clone.lock().unwrap().sender.take() {
                    let _ = sender.send(Err(SyncError::Network(err_msg.to_string())));
                }
                let _ = win.close();
                return;
            }
            if let Some(total_str) = title.strip_prefix("__OX3F_START__:") {
                if let Ok(total) = total_str.parse::<usize>() {
                    let mut guard = collector_clone.lock().unwrap();
                    guard.expected = total;
                    guard.chunks = vec![None; total];
                }
                return;
            }
            if let Some(rest) = title.strip_prefix("__OX3F_CHUNK__:") {
                if let Some((idx_str, body)) = rest.split_once(':') {
                    if let Ok(idx) = idx_str.parse::<usize>() {
                        let mut guard = collector_clone.lock().unwrap();
                        if idx < guard.chunks.len() {
                            guard.chunks[idx] = Some(body.to_string());
                        }
                    }
                }
                return;
            }
            if title == "__OX3F_END__" {
                let mut guard = collector_clone.lock().unwrap();
                let result = reassemble_chunks(guard.expected, &guard.chunks);
                if let Some(sender) = guard.sender.take() {
                    let _ = sender.send(result);
                }
                let _ = win.close();
            }
        })
        .build()
        .map_err(|e| SyncError::Network(format!("failed to open sync webview: {e}")))?;

    if let Some(sess) = session {
        for cookie in build_session_cookies(sess) {
            let _ = window.set_cookie(cookie);
        }
        let _ = window.navigate(sync_url);
    }

    let result = match tokio::time::timeout(Duration::from_secs(90), rx).await {
        Ok(Ok(res)) => res,
        Ok(Err(_)) => Err(SyncError::Network(
            "sync webview closed before completion".to_string(),
        )),
        Err(_) => Err(SyncError::Network("sync webview timed out".to_string())),
    };

    let _ = window.close();
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::LeetCodeSession;

    #[test]
    fn build_session_cookies_creates_leetcode_cookies_for_manual_session() {
        let session = LeetCodeSession {
            leetcode_session: "sess-abc".to_string(),
            csrftoken: Some("csrf-xyz".to_string()),
            cf_clearance: None,
        };
        let cookies = build_session_cookies(&session);
        assert_eq!(cookies.len(), 2);
        assert_eq!(cookies[0].name(), "LEETCODE_SESSION");
        assert_eq!(cookies[0].value(), "sess-abc");
        assert_eq!(cookies[0].domain(), Some("leetcode.com"));
        assert_eq!(cookies[0].http_only(), Some(true));
        assert_eq!(cookies[1].name(), "csrftoken");
        assert_eq!(cookies[1].value(), "csrf-xyz");
    }

    #[test]
    fn reassemble_chunks_rejects_missing_chunks_and_accepts_complete_payload() {
        let missing = vec![Some(r#"{"user_name":"a""#.to_string()), None];
        assert!(matches!(
            reassemble_chunks(2, &missing),
            Err(SyncError::Parse(_))
        ));

        let complete = vec![
            Some(r#"{"user_name":"alice","#.to_string()),
            Some(r#""pairs":[["two-sum","ac"]]}"#.to_string()),
        ];
        let parsed = reassemble_chunks(2, &complete).unwrap();
        assert_eq!(parsed.username, "alice");
        assert_eq!(parsed.statuses.get("two-sum"), Some(&SolveStatus::Ac));
    }

    #[test]
    fn sync_script_checks_html_before_json_parse() {
        assert!(SYNC_INIT_SCRIPT.contains("res.text()"));
        assert!(SYNC_INIT_SCRIPT.contains("JSON.parse"));
    }
}
