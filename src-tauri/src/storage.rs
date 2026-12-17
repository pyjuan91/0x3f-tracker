use crate::models::{CachedProgress, LeetCodeSession};
use std::fs;
use std::path::{Path, PathBuf};

#[cfg(target_os = "macos")]
const KEYRING_SERVICE: &str = "com.ox3f.tracker";
#[cfg(target_os = "macos")]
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

/// An OS secret store holding one value. Errors must never contain the value.
pub trait SecretBackend: Send + Sync {
    /// `Ok(None)` means nothing is stored.
    fn get(&self) -> Result<Option<String>, String>;
    fn set(&self, value: &str) -> Result<(), String>;
    /// Deleting when nothing is stored succeeds.
    fn delete(&self) -> Result<(), String>;
}

#[cfg(target_os = "macos")]
pub struct KeychainBackend {
    service: String,
    user: String,
}

#[cfg(target_os = "macos")]
impl KeychainBackend {
    pub fn new(service: &str, user: &str) -> Self {
        Self {
            service: service.to_string(),
            user: user.to_string(),
        }
    }

    fn entry(&self) -> Result<keyring::Entry, String> {
        keyring::Entry::new(&self.service, &self.user)
            .map_err(|e| format!("failed to open keychain: {e}"))
    }
}

#[cfg(target_os = "macos")]
impl SecretBackend for KeychainBackend {
    fn get(&self) -> Result<Option<String>, String> {
        match self.entry()?.get_password() {
            Ok(value) => Ok(Some(value)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(format!("failed to read keychain: {e}")),
        }
    }

    fn set(&self, value: &str) -> Result<(), String> {
        self.entry()?
            .set_password(value)
            .map_err(|e| format!("failed to write keychain: {e}"))
    }

    fn delete(&self) -> Result<(), String> {
        match self.entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!("failed to delete from keychain: {e}")),
        }
    }
}

/// Stores the session in the OS secret store where there is one, and in a
/// private file otherwise or when the secret store does not keep the value.
pub struct KeyringCredentialStore {
    backend: Option<Box<dyn SecretBackend>>,
    fallback: FileCredentialStore,
}

impl KeyringCredentialStore {
    pub fn new(fallback_path: PathBuf) -> Self {
        #[cfg(target_os = "macos")]
        let backend: Option<Box<dyn SecretBackend>> =
            Some(Box::new(KeychainBackend::new(KEYRING_SERVICE, KEYRING_USER)));
        #[cfg(not(target_os = "macos"))]
        let backend = None;
        Self::with_backend(backend, fallback_path)
    }

    fn with_backend(backend: Option<Box<dyn SecretBackend>>, fallback_path: PathBuf) -> Self {
        Self {
            backend,
            fallback: FileCredentialStore::new(fallback_path),
        }
    }
}

impl CredentialStore for KeyringCredentialStore {
    fn load(&self) -> Option<LeetCodeSession> {
        // The file only exists when the last save could not use the secret
        // store, so it is newer than anything stored there.
        self.fallback.load().or_else(|| {
            let raw = self.backend.as_ref()?.get().ok()??;
            serde_json::from_str(&raw).ok()
        })
    }

    fn save(&self, session: &LeetCodeSession) -> Result<(), String> {
        let serialized = serde_json::to_string(session)
            .map_err(|e| format!("failed to serialize session: {e}"))?;
        if let Some(backend) = &self.backend {
            // Read back: a store can report success without keeping the value.
            let stored = backend.set(&serialized).and_then(|()| backend.get());
            if matches!(stored, Ok(Some(value)) if value == serialized) {
                return self.fallback.clear();
            }
        }
        self.fallback.save(session)
    }

    fn clear(&self) -> Result<(), String> {
        let file = self.fallback.clear();
        let secret = self.backend.as_ref().map_or(Ok(()), |backend| {
            backend.delete()?;
            // Check: the macOS keychain API used here ignores failed deletes.
            match backend.get()? {
                None => Ok(()),
                Some(_) => Err("the saved session could not be deleted".to_string()),
            }
        });
        file.and(secret)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{CachedProgress, LeetCodeSession, ProblemSet, SolveStatus};
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};
    use tempfile::tempdir;

    #[derive(Clone, Default)]
    struct FakeBackend {
        value: Arc<Mutex<Option<String>>>,
        fail_set: bool,
        forget_set: bool,
        fail_delete: bool,
        forget_delete: bool,
    }

    impl SecretBackend for FakeBackend {
        fn get(&self) -> Result<Option<String>, String> {
            Ok(self.value.lock().unwrap().clone())
        }

        fn set(&self, value: &str) -> Result<(), String> {
            if self.fail_set {
                return Err("set failed".to_string());
            }
            if !self.forget_set {
                *self.value.lock().unwrap() = Some(value.to_string());
            }
            Ok(())
        }

        fn delete(&self) -> Result<(), String> {
            if self.fail_delete {
                return Err("delete failed".to_string());
            }
            if !self.forget_delete {
                *self.value.lock().unwrap() = None;
            }
            Ok(())
        }
    }

    fn session(id: &str) -> LeetCodeSession {
        LeetCodeSession {
            leetcode_session: id.to_string(),
            csrftoken: None,
            cf_clearance: None,
        }
    }

    fn loaded_id(store: &KeyringCredentialStore) -> Option<String> {
        store.load().map(|s| s.leetcode_session)
    }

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
    fn keyring_store_round_trip_leaves_no_file() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("creds.json");
        let store = KeyringCredentialStore::with_backend(
            Some(Box::new(FakeBackend::default())),
            path.clone(),
        );
        store.save(&session("a")).unwrap();
        assert_eq!(loaded_id(&store).as_deref(), Some("a"));
        assert!(!path.exists());
    }

    #[test]
    fn keyring_store_uses_file_when_backend_forgets() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("creds.json");
        let backend = FakeBackend {
            forget_set: true,
            ..Default::default()
        };
        let store = KeyringCredentialStore::with_backend(Some(Box::new(backend)), path.clone());
        store.save(&session("a")).unwrap();
        assert_eq!(loaded_id(&store).as_deref(), Some("a"));
        assert!(path.exists());
    }

    #[test]
    fn keyring_store_prefers_newer_file_over_stale_item() {
        let dir = tempdir().unwrap();
        let backend = FakeBackend {
            fail_set: true,
            ..Default::default()
        };
        *backend.value.lock().unwrap() = Some(serde_json::to_string(&session("old")).unwrap());
        let store = KeyringCredentialStore::with_backend(
            Some(Box::new(backend)),
            dir.path().join("creds.json"),
        );
        assert_eq!(loaded_id(&store).as_deref(), Some("old"));
        store.save(&session("new")).unwrap();
        assert_eq!(loaded_id(&store).as_deref(), Some("new"));
    }

    #[test]
    fn keyring_store_without_backend_uses_file() {
        let dir = tempdir().unwrap();
        let store = KeyringCredentialStore::with_backend(None, dir.path().join("creds.json"));
        store.save(&session("a")).unwrap();
        assert_eq!(loaded_id(&store).as_deref(), Some("a"));
    }

    #[test]
    fn keyring_store_loads_existing_file() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("creds.json");
        FileCredentialStore::new(path.clone())
            .save(&session("a"))
            .unwrap();
        let store =
            KeyringCredentialStore::with_backend(Some(Box::new(FakeBackend::default())), path);
        assert_eq!(loaded_id(&store).as_deref(), Some("a"));
    }

    #[test]
    fn keyring_store_clear_reports_failed_delete() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("creds.json");
        FileCredentialStore::new(path.clone())
            .save(&session("a"))
            .unwrap();
        let backend = FakeBackend {
            fail_delete: true,
            ..Default::default()
        };
        let store = KeyringCredentialStore::with_backend(Some(Box::new(backend)), path.clone());
        assert!(store.clear().is_err());
        assert!(!path.exists());
    }

    #[test]
    fn keyring_store_clear_reports_item_that_survives_delete() {
        let dir = tempdir().unwrap();
        let backend = FakeBackend {
            forget_delete: true,
            ..Default::default()
        };
        let store = KeyringCredentialStore::with_backend(
            Some(Box::new(backend)),
            dir.path().join("creds.json"),
        );
        store.save(&session("a")).unwrap();
        assert!(store.clear().is_err());
    }

    #[cfg(target_os = "macos")]
    #[test]
    #[ignore = "touches the login keychain"]
    fn keychain_backend_round_trip() {
        let new = || KeychainBackend::new("com.ox3f.tracker.test", "round-trip");
        new().set("made-up").unwrap();
        let stored = new().get();
        new().delete().unwrap();
        assert_eq!(stored.unwrap().as_deref(), Some("made-up"));
        assert_eq!(new().get().unwrap(), None);
        new().delete().unwrap();
    }

    #[test]
    fn bundled_problemset_deserializes_cleanly() {
        let raw = include_str!("../resources/problemset.json");
        let ps: ProblemSet = serde_json::from_str(raw).unwrap();
        assert_eq!(ps.topics.len(), 12);
    }
}
