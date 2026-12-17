use crate::leetcode::{ParsedSync, SyncError, DESKTOP_USER_AGENT};
use crate::models::SolveStatus;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;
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
    const chunkSize = 1800;
    const total = Math.ceil(payloadStr.length / chunkSize);
    document.title = "__OX3F_START__:" + total;
    let i = 0;
    function next() {
      if (i >= total) {
        document.title = "__OX3F_END__";
        return;
      }
      document.title = "__OX3F_CHUNK__:" + i + ":" + payloadStr.slice(i * chunkSize, (i + 1) * chunkSize);
      i++;
      setTimeout(next, 15);
    }
    setTimeout(next, 15);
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
      const data = await res.json();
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

pub async fn fetch_progress_via_webview(app: &AppHandle) -> Result<ParsedSync, SyncError> {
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

    let window = WebviewWindowBuilder::new(app, SYNC_WINDOW_LABEL, WebviewUrl::External(sync_url))
        .title("LeetCode Verification")
        .inner_size(900.0, 680.0)
        .visible(false)
        .user_agent(DESKTOP_USER_AGENT)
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
                let joined: String = guard
                    .chunks
                    .iter()
                    .filter_map(|c| c.as_deref())
                    .collect();
                let result = serde_json::from_str::<CompactPayload>(&joined)
                    .map_err(|e| SyncError::Parse(e.to_string()))
                    .map(|p| {
                        let mut statuses = HashMap::new();
                        for (slug, st) in p.pairs {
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
                        ParsedSync {
                            username: p.user_name,
                            statuses,
                        }
                    });
                if let Some(sender) = guard.sender.take() {
                    let _ = sender.send(result);
                }
                let _ = win.close();
            }
        })
        .build()
        .map_err(|e| SyncError::Network(format!("failed to open sync webview: {e}")))?;

    let result = match tokio::time::timeout(Duration::from_secs(90), rx).await {
        Ok(Ok(res)) => res,
        Ok(Err(_)) => Err(SyncError::Network("sync webview closed before completion".to_string())),
        Err(_) => Err(SyncError::Network("sync webview timed out".to_string())),
    };

    let _ = window.close();
    result
}
