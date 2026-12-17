use crate::models::{CachedProgress, LeetCodeSession};
use std::fs;
use std::path::{Path, PathBuf};

const KEYRING_SERVICE: &str = "com.ox3f.tracker";
const KEYRING_USER: &str = "leetcode-session";

pub fn load_cache(path: &Path) -> CachedProgress {
    let Ok(bytes) = fs::read(path) else {
        return CachedProgress::default();
    };
    serde_json::from_slice(&bytes).unwrap_or_default()
}

pub fn save_cache(path: &Path, cache: &CachedProgress) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("failed to create cache dir: {e}"))?;
    }
    let tmp_path = path.with_extension("json.tmp");
    let data = serde_json::to_vec_pretty(cache)
        .map_err(|e| format!("failed to serialize cache: {e}"))?;
    fs::write(&tmp_path, data).map_err(|e| format!("failed to write temp cache: {e}"))?;
    fs::rename(&tmp_path, path).map_err(|e| format!("failed to persist cache: {e}"))?;
    Ok(())
}

pub trait CredentialStore: Send + Sync {
    fn load(&self) -> Option<LeetCodeSession>;
    fn save(&self, session: &LeetCodeSession) -> Result<(), String>;
    fn clear(&self) -> Result<(), String>;
}

pub struct FileCredentialStore {
    path: PathBuf,
}

impl FileCredentialStore {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }
}

impl CredentialStore for FileCredentialStore {
    fn load(&self) -> Option<LeetCodeSession> {
        let bytes = fs::read(&self.path).ok()?;
        serde_json::from_slice(&bytes).ok()
    }

    fn save(&self, session: &LeetCodeSession) -> Result<(), String> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("failed to create credential dir: {e}"))?;
        }
        let data = serde_json::to_vec(session)
            .map_err(|e| format!("failed to serialize session: {e}"))?;
        fs::write(&self.path, data).map_err(|e| format!("failed to write credentials: {e}"))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let perms = fs::Permissions::from_mode(0o600);
            let _ = fs::set_permissions(&self.path, perms);
        }
        Ok(())
    }

    fn clear(&self) -> Result<(), String> {
        if self.path.exists() {
            fs::remove_file(&self.path)
                .map_err(|e| format!("failed to delete credentials: {e}"))?;
        }
        Ok(())
    }
}

pub struct KeyringCredentialStore {
    fallback: FileCredentialStore,
}

impl KeyringCredentialStore {
    pub fn new(fallback_path: PathBuf) -> Self {
        Self {
            fallback: FileCredentialStore::new(fallback_path),
        }
    }

    fn entry() -> Result<keyring::Entry, keyring::Error> {
        keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER)
    }
}

impl CredentialStore for KeyringCredentialStore {
    fn load(&self) -> Option<LeetCodeSession> {
        if let Ok(entry) = Self::entry() {
            if let Ok(raw) = entry.get_password() {
                if let Ok(session) = serde_json::from_str::<LeetCodeSession>(&raw) {
                    return Some(session);
                }
            }
        }
        self.fallback.load()
    }

    fn save(&self, session: &LeetCodeSession) -> Result<(), String> {
        let serialized = serde_json::to_string(session)
            .map_err(|e| format!("failed to serialize session: {e}"))?;
        if let Ok(entry) = Self::entry() {
            if entry.set_password(&serialized).is_ok() {
                let _ = self.fallback.clear();
                return Ok(());
            }
        }
        self.fallback.save(session)
    }

    fn clear(&self) -> Result<(), String> {
        if let Ok(entry) = Self::entry() {
            let _ = entry.delete_credential();
        }
        self.fallback.clear()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{CachedProgress, LeetCodeSession, ProblemSet, SolveStatus};
    use std::collections::HashMap;
    use tempfile::tempdir;

    #[test]
    fn load_cache_returns_default_when_file_missing() {
        let dir = tempdir().unwrap();
        let cache = load_cache(&dir.path().join("missing.json"));
        assert!(cache.username.is_none());
        assert!(cache.statuses.is_empty());
    }

    #[test]
    fn load_cache_returns_default_when_json_corrupt() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("cache.json");
        std::fs::write(&path, "{not valid json").unwrap();
        let cache = load_cache(&path);
        assert!(cache.username.is_none());
        assert!(cache.statuses.is_empty());
    }

    #[test]
    fn save_and_load_cache_round_trip() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("nested").join("cache.json");
        let mut statuses = HashMap::new();
        statuses.insert("two-sum".to_string(), SolveStatus::Ac);
        statuses.insert("add-two-numbers".to_string(), SolveStatus::NotAc);
        let original = CachedProgress {
            username: Some("alice".to_string()),
            last_synced_at: Some("2026-12-17T08:00:00Z".to_string()),
            statuses,
        };
        save_cache(&path, &original).unwrap();
        let loaded = load_cache(&path);
        assert_eq!(loaded.username.as_deref(), Some("alice"));
        assert_eq!(loaded.statuses.get("two-sum"), Some(&SolveStatus::Ac));
        assert_eq!(
            loaded.statuses.get("add-two-numbers"),
            Some(&SolveStatus::NotAc)
        );
    }

    #[test]
    fn file_credential_store_round_trip_and_clear() {
        let dir = tempdir().unwrap();
        let store = FileCredentialStore::new(dir.path().join("creds.json"));
        assert!(store.load().is_none());

        let session = LeetCodeSession {
            leetcode_session: "sess-123".to_string(),
            csrftoken: Some("csrf-456".to_string()),
            cf_clearance: None,
        };
        store.save(&session).unwrap();
        let loaded = store.load().unwrap();
        assert_eq!(loaded.leetcode_session, "sess-123");
        assert_eq!(loaded.csrftoken.as_deref(), Some("csrf-456"));

        store.clear().unwrap();
        assert!(store.load().is_none());
    }

    #[test]
    fn bundled_problemset_deserializes_cleanly() {
        let raw = include_str!("../resources/problemset.json");
        let ps: ProblemSet = serde_json::from_str(raw).unwrap();
        assert_eq!(ps.topics.len(), 12);
    }
}
