use crate::models::{LeetCodeSession, SolveStatus};
use serde::Deserialize;
use std::collections::HashMap;
use thiserror::Error;

pub const LEETCODE_PROBLEMS_ALL_URL: &str = "https://leetcode.com/api/problems/all/";
pub const DESKTOP_USER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[derive(Debug, PartialEq, Eq, Error)]
pub enum SyncError {
    #[error("LeetCode session is expired or unauthenticated")]
    Unauthenticated,
    #[error("Cloudflare challenge intercepted the request")]
    CloudflareChallenge,
    #[error("Network error: {0}")]
    Network(String),
    #[error("Failed to parse LeetCode response: {0}")]
    Parse(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedSync {
    pub username: String,
    pub statuses: HashMap<String, SolveStatus>,
}

#[derive(Deserialize)]
struct ProblemsAllPayload {
    user_name: Option<String>,
    stat_status_pairs: Option<Vec<StatStatusPair>>,
}

#[derive(Deserialize)]
struct StatStatusPair {
    stat: Option<StatEntry>,
    status: Option<String>,
}

#[derive(Deserialize)]
struct StatEntry {
    #[serde(rename = "question__title_slug")]
    question_title_slug: Option<String>,
}

pub fn build_cookie_header(session: &LeetCodeSession) -> String {
    let mut parts = vec![format!("LEETCODE_SESSION={}", session.leetcode_session)];
    if let Some(csrf) = session.csrftoken.as_deref().filter(|s| !s.is_empty()) {
        parts.push(format!("csrftoken={csrf}"));
    }
    if let Some(cf) = session.cf_clearance.as_deref().filter(|s| !s.is_empty()) {
        parts.push(format!("cf_clearance={cf}"));
    }
    parts.join("; ")
}

fn looks_like_html_challenge(body: &str) -> bool {
    let trimmed = body.trim_start();
    trimmed.starts_with("<!DOCTYPE html")
        || trimmed.starts_with("<!doctype html")
        || trimmed.starts_with("<html")
        || trimmed.contains("Just a moment")
        || trimmed.contains("cf-challenge")
}

pub fn parse_problems_all_response(status_code: u16, body: &str) -> Result<ParsedSync, SyncError> {
    if status_code == 403 || status_code == 503 {
        return Err(SyncError::CloudflareChallenge);
    }
    if status_code == 401 {
        return Err(SyncError::Unauthenticated);
    }
    if looks_like_html_challenge(body) {
        return Err(SyncError::CloudflareChallenge);
    }
    if status_code != 200 {
        return Err(SyncError::Network(format!("HTTP {status_code}")));
    }

    let payload: ProblemsAllPayload =
        serde_json::from_str(body).map_err(|e| SyncError::Parse(e.to_string()))?;

    let username = payload.user_name.unwrap_or_default().trim().to_string();
    if username.is_empty() {
        return Err(SyncError::Unauthenticated);
    }

    let mut statuses = HashMap::new();
    for pair in payload.stat_status_pairs.unwrap_or_default() {
        let Some(slug) = pair.stat.and_then(|s| s.question_title_slug) else {
            continue;
        };
        match pair.status.as_deref() {
            Some("ac") => {
                statuses.insert(slug, SolveStatus::Ac);
            }
            Some("notac") => {
                statuses.insert(slug, SolveStatus::NotAc);
            }
            _ => {}
        }
    }

    Ok(ParsedSync { username, statuses })
}

pub async fn fetch_progress_http(session: &LeetCodeSession) -> Result<ParsedSync, SyncError> {
    let client = reqwest::Client::builder()
        .user_agent(DESKTOP_USER_AGENT)
        .build()
        .map_err(|e| SyncError::Network(e.to_string()))?;

    let response = client
        .get(LEETCODE_PROBLEMS_ALL_URL)
        .header("Cookie", build_cookie_header(session))
        .header("Referer", "https://leetcode.com/problemset/")
        .header("Accept", "application/json, text/plain, */*")
        .send()
        .await
        .map_err(|e| SyncError::Network(e.to_string()))?;

    let status = response.status().as_u16();
    let body = response
        .text()
        .await
        .map_err(|e| SyncError::Network(e.to_string()))?;

    parse_problems_all_response(status, &body)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{LeetCodeSession, SolveStatus};

    #[test]
    fn parse_valid_authenticated_response() {
        let body = r#"{
            "user_name": "alice",
            "stat_status_pairs": [
                {"stat": {"question__title_slug": "two-sum"}, "status": "ac"},
                {"stat": {"question__title_slug": "add-two-numbers"}, "status": "notac"},
                {"stat": {"question__title_slug": "median-of-two-sorted-arrays"}, "status": null}
            ]
        }"#;
        let parsed = parse_problems_all_response(200, body).unwrap();
        assert_eq!(parsed.username, "alice");
        assert_eq!(parsed.statuses.get("two-sum"), Some(&SolveStatus::Ac));
        assert_eq!(
            parsed.statuses.get("add-two-numbers"),
            Some(&SolveStatus::NotAc)
        );
        assert_eq!(parsed.statuses.get("median-of-two-sorted-arrays"), None);
    }

    #[test]
    fn parse_unauthenticated_200_with_empty_username_returns_unauthenticated() {
        let body = r#"{
            "user_name": "",
            "stat_status_pairs": [
                {"stat": {"question__title_slug": "two-sum"}, "status": null}
            ]
        }"#;
        let err = parse_problems_all_response(200, body).unwrap_err();
        assert_eq!(err, SyncError::Unauthenticated);
    }

    #[test]
    fn parse_403_returns_cloudflare_challenge() {
        let err = parse_problems_all_response(403, "<html>Just a moment...</html>").unwrap_err();
        assert_eq!(err, SyncError::CloudflareChallenge);
    }

    #[test]
    fn parse_200_html_challenge_returns_cloudflare_challenge() {
        let err = parse_problems_all_response(
            200,
            "<!DOCTYPE html><html><title>Just a moment...</title></html>",
        )
        .unwrap_err();
        assert_eq!(err, SyncError::CloudflareChallenge);
    }

    #[test]
    fn build_cookie_header_includes_present_cookies() {
        let session = LeetCodeSession {
            leetcode_session: "abc".to_string(),
            csrftoken: Some("def".to_string()),
            cf_clearance: Some("ghi".to_string()),
        };
        assert_eq!(
            build_cookie_header(&session),
            "LEETCODE_SESSION=abc; csrftoken=def; cf_clearance=ghi"
        );

        let minimal = LeetCodeSession {
            leetcode_session: "only".to_string(),
            csrftoken: None,
            cf_clearance: None,
        };
        assert_eq!(build_cookie_header(&minimal), "LEETCODE_SESSION=only");
    }
}
