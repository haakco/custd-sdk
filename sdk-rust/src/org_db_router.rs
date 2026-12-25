//! Per-organisation database handle router backed by Hosting's live mounted credentials directory.
//!
//! Mirrors the canonical Go `OrgDBRouter[T]` in `sdk-go/org_db_router.go`:
//! - Reads `<dir>/<key>.json` and `<dir>/_meta.json` (`schemaVersion == 1`).
//! - Defaults `<dir>` to `HOSTING_DATABASE_CREDENTIALS_DIR`, else `/run/hosting/databases`.
//! - Validates keys against `^[a-z][a-z0-9_]{0,62}$`.
//! - Caches handles per key with per-key locking, hot-swaps on `credentialVersion` or SHA-256
//!   digest change, evicts idle handles past `idle_ttl`, and fails closed on missing/corrupt
//!   credential files without leaking secrets in `Debug`, `Display`, or errors.

use std::collections::HashMap;
use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use ring::digest::{SHA256, digest};
use serde::{Deserialize, Serialize};

use crate::ApplicationPrincipal;
use crate::wire::null_as_empty;

/// Default Hosting live mounted Secret directory carrying per-database credential JSON files and
/// `_meta.json`.
pub const DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR: &str = "/run/hosting/databases";

/// Environment variable overriding [`DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR`] when
/// [`OrgDBRouterConfig::dir`] is unset or empty.
pub const ENV_HOSTING_DATABASE_CREDENTIALS_DIR: &str = "HOSTING_DATABASE_CREDENTIALS_DIR";

/// Default idle duration after which [`OrgDBRouter::evict_idle`] closes a cached handle.
pub const DEFAULT_ORG_DB_IDLE_TTL: Duration = Duration::from_secs(5 * 60);

/// Default minimum interval between credential file reads per key returned by
/// [`OrgDBRouterConfig::default`].
pub const DEFAULT_ORG_DB_REFRESH_INTERVAL: Duration = Duration::from_secs(2);

/// Supported credential and metadata file `schemaVersion`.
pub const ORG_DATABASE_SCHEMA_VERSION: i32 = 1;

/// Maps an organisation ID to its Hosting database key.
pub type OrgKeyMapper = Arc<dyn Fn(&str) -> std::result::Result<String, OrgDBError> + Send + Sync>;

/// Clock provider for [`OrgDBRouter`].
pub type OrgDBClock = Arc<dyn Fn() -> SystemTime + Send + Sync>;

/// Why an organisation database lookup or router operation failed. Never contains passwords, URLs,
/// or raw credential file contents.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OrgDBError {
    /// Credential file is missing, malformed, unsupported schema, or handle failed to open.
    Unavailable(String),
    /// Mapped database key violates `^[a-z][a-z0-9_]{0,62}$` or organisation ID is empty.
    InvalidKey(String),
    /// Lookup arrived after [`OrgDBRouter::close`].
    RouterClosed,
    /// Router configuration is invalid.
    InvalidConfig(String),
}

impl OrgDBError {
    /// Reports whether the organisation's database credential or handle is unavailable.
    pub fn is_unavailable(&self) -> bool {
        matches!(self, Self::Unavailable(_))
    }

    /// Reports whether the database key or organisation ID is invalid.
    pub fn is_invalid_key(&self) -> bool {
        matches!(self, Self::InvalidKey(_))
    }

    /// Reports whether the router has already been closed.
    pub fn is_closed(&self) -> bool {
        matches!(self, Self::RouterClosed)
    }
}

impl fmt::Display for OrgDBError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Unavailable(msg) => {
                write!(f, "custd: organisation database unavailable: {msg}")
            }
            Self::InvalidKey(msg) => {
                write!(f, "custd: invalid organisation database key: {msg}")
            }
            Self::RouterClosed => f.write_str("custd: organisation database router closed"),
            Self::InvalidConfig(msg) => write!(f, "custd: {msg}"),
        }
    }
}

impl std::error::Error for OrgDBError {}

/// One `<dir>/<key>.json` record in Hosting's live mounted database credentials directory.
///
/// `password` and `url` are secrets and are ALWAYS omitted from [`fmt::Debug`] and [`fmt::Display`].
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrgDatabaseCredential {
    pub schema_version: i32,
    pub key: String,
    #[serde(default)]
    pub database_uuid: String,
    #[serde(default)]
    pub engine: String,
    #[serde(default)]
    pub host: String,
    #[serde(default)]
    pub port: u16,
    #[serde(default)]
    pub database: String,
    #[serde(default)]
    pub user: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tls_ca_path: Option<String>,
    #[serde(default)]
    pub credential_version: i32,
    #[serde(default)]
    pub desired_generation: i64,
}

impl fmt::Display for OrgDatabaseCredential {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "OrgDatabaseCredential{{key={:?} databaseUuid={:?} engine={:?} host={:?} port={} database={:?} user={:?} credentialVersion={} desiredGeneration={}}}",
            self.key,
            self.database_uuid,
            self.engine,
            self.host,
            self.port,
            self.database,
            self.user,
            self.credential_version,
            self.desired_generation,
        )
    }
}

impl fmt::Debug for OrgDatabaseCredential {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Display::fmt(self, f)
    }
}

/// Describes `<dir>/_meta.json` in Hosting's live mounted database credentials directory.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrgDatabaseMeta {
    pub schema_version: i32,
    #[serde(default)]
    pub desired_generation: i64,
    #[serde(default)]
    pub credential_revision: i64,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub keys: Vec<String>,
    #[serde(default)]
    pub digest: String,
}

/// Configuration for [`OrgDBRouter`].
#[derive(Clone)]
pub struct OrgDBRouterConfig {
    /// Mounted database credentials directory. `None` or empty defaults to
    /// `HOSTING_DATABASE_CREDENTIALS_DIR`, else `/run/hosting/databases`.
    pub dir: Option<PathBuf>,
    /// How long an unused handle stays cached before [`OrgDBRouter::evict_idle`] closes it.
    /// Zero defaults to 5 minutes.
    pub idle_ttl: Duration,
    /// Minimum interval between credential file reads for a cached key. Zero checks the credential
    /// file on every call; [`OrgDBRouterConfig::default`] sets 2 seconds.
    pub refresh_interval: Duration,
    /// Optional mapper from organisation ID to Hosting database key. `None` validates the
    /// organisation ID directly as a Hosting database key.
    pub key_for_organisation: Option<OrgKeyMapper>,
    /// Optional clock override for deterministic tests; `None` defaults to [`SystemTime::now`].
    pub now: Option<OrgDBClock>,
}

impl Default for OrgDBRouterConfig {
    fn default() -> Self {
        Self {
            dir: Some(resolve_org_db_dir(None)),
            idle_ttl: DEFAULT_ORG_DB_IDLE_TTL,
            refresh_interval: DEFAULT_ORG_DB_REFRESH_INTERVAL,
            key_for_organisation: None,
            now: None,
        }
    }
}

impl fmt::Debug for OrgDBRouterConfig {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("OrgDBRouterConfig")
            .field("dir", &self.dir)
            .field("idle_ttl", &self.idle_ttl)
            .field("refresh_interval", &self.refresh_interval)
            .field("key_for_organisation", &self.key_for_organisation.is_some())
            .finish()
    }
}

/// Checks that `key` matches Hosting's strict database key grammar (`^[a-z][a-z0-9_]{0,62}$`),
/// rejecting traversal segments, punctuation, and uppercase characters.
pub fn validate_org_database_key(key: &str) -> std::result::Result<(), OrgDBError> {
    let bytes = key.as_bytes();
    if bytes.is_empty() || bytes.len() > 63 || !bytes[0].is_ascii_lowercase() {
        return Err(OrgDBError::InvalidKey(format!("{key:?}")));
    }
    if !bytes[1..]
        .iter()
        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || *b == b'_')
    {
        return Err(OrgDBError::InvalidKey(format!("{key:?}")));
    }
    Ok(())
}

/// Reads and validates `<dir>/_meta.json` without leaking raw file contents.
pub fn read_org_database_meta(
    dir: Option<&Path>,
) -> std::result::Result<OrgDatabaseMeta, OrgDBError> {
    let resolved = resolve_org_db_dir(dir);
    let raw = fs::read(resolved.join("_meta.json"))
        .map_err(|err| OrgDBError::Unavailable(format!("read metadata: {err}")))?;
    let meta: OrgDatabaseMeta = serde_json::from_slice(&raw)
        .map_err(|_| OrgDBError::Unavailable("invalid metadata payload".to_owned()))?;
    if meta.schema_version != ORG_DATABASE_SCHEMA_VERSION {
        return Err(OrgDBError::Unavailable(format!(
            "unsupported metadata schema version {}",
            meta.schema_version
        )));
    }
    Ok(meta)
}

type OpenHandleFn<T> =
    Box<dyn Fn(&OrgDatabaseCredential) -> std::result::Result<T, String> + Send + Sync>;
type CloseHandleFn<T> = Box<dyn Fn(T) + Send + Sync>;

struct OrgDBSlot<T> {
    handle: Option<T>,
    version: i32,
    digest: [u8; 32],
    last_used: Option<SystemTime>,
    checked_at: Option<SystemTime>,
}

impl<T> Default for OrgDBSlot<T> {
    fn default() -> Self {
        Self {
            handle: None,
            version: 0,
            digest: [0u8; 32],
            last_used: None,
            checked_at: None,
        }
    }
}

struct RouterState<T> {
    closed: bool,
    slots: HashMap<String, Arc<Mutex<OrgDBSlot<T>>>>,
}

/// Lazily opens, caches, hot-rotates, and evicts per-organisation database handles backed by
/// Hosting's live mounted database credentials directory. Safe for concurrent use across threads.
pub struct OrgDBRouter<T: Clone + Send + Sync + 'static> {
    dir: PathBuf,
    idle_ttl: Duration,
    refresh_interval: Duration,
    key_for_organisation: OrgKeyMapper,
    now: OrgDBClock,
    open_fn: OpenHandleFn<T>,
    close_fn: CloseHandleFn<T>,
    state: Mutex<RouterState<T>>,
}

impl<T: Clone + Send + Sync + 'static> fmt::Debug for OrgDBRouter<T> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("OrgDBRouter")
            .field("dir", &self.dir)
            .field("idle_ttl", &self.idle_ttl)
            .field("refresh_interval", &self.refresh_interval)
            .finish()
    }
}

impl<T: Clone + Send + Sync + 'static> OrgDBRouter<T> {
    /// Creates a generic organisation-to-database handle router.
    pub fn new<Open, Close, E>(
        cfg: OrgDBRouterConfig,
        open: Open,
        close: Close,
    ) -> std::result::Result<Self, OrgDBError>
    where
        Open: Fn(&OrgDatabaseCredential) -> std::result::Result<T, E> + Send + Sync + 'static,
        Close: Fn(T) + Send + Sync + 'static,
        E: fmt::Display,
    {
        let idle_ttl = if cfg.idle_ttl.is_zero() {
            DEFAULT_ORG_DB_IDLE_TTL
        } else {
            cfg.idle_ttl
        };
        let key_for_organisation: OrgKeyMapper = cfg
            .key_for_organisation
            .unwrap_or_else(|| Arc::new(default_key_for_organisation));
        let now: OrgDBClock = cfg.now.unwrap_or_else(|| Arc::new(SystemTime::now));
        let dir = resolve_org_db_dir(cfg.dir.as_deref());

        Ok(Self {
            dir,
            idle_ttl,
            refresh_interval: cfg.refresh_interval,
            key_for_organisation,
            now,
            open_fn: Box::new(move |cred| open(cred).map_err(|err| err.to_string())),
            close_fn: Box::new(close),
            state: Mutex::new(RouterState {
                closed: false,
                slots: HashMap::new(),
            }),
        })
    }

    /// Returns the resolved credentials directory path.
    pub fn dir(&self) -> &Path {
        &self.dir
    }

    /// Reads `<dir>/_meta.json` from the router's configured credentials directory.
    pub fn meta(&self) -> std::result::Result<OrgDatabaseMeta, OrgDBError> {
        read_org_database_meta(Some(&self.dir))
    }

    /// Returns the database handle for `principal.organisation_id`, failing closed when `principal`
    /// is `None` or has an empty `organisation_id`.
    pub fn for_principal(
        &self,
        principal: Option<&ApplicationPrincipal>,
    ) -> std::result::Result<T, OrgDBError> {
        let Some(principal) = principal else {
            return Err(OrgDBError::Unavailable(
                "missing organisation principal".to_owned(),
            ));
        };
        if principal.organisation_id.trim().is_empty() {
            return Err(OrgDBError::Unavailable(
                "missing organisation principal".to_owned(),
            ));
        }
        self.for_organisation(&principal.organisation_id)
    }

    /// Resolves `organisation_id` to its validated Hosting database key, verifies the mounted
    /// credential file, and returns a live handle. Hot-swaps on `credentialVersion` or SHA-256
    /// digest changes and fails closed if the credential file disappears or becomes invalid.
    pub fn for_organisation(&self, organisation_id: &str) -> std::result::Result<T, OrgDBError> {
        if self.is_closed() {
            return Err(OrgDBError::RouterClosed);
        }
        let key = self.resolve_key(organisation_id)?;
        let slot = self.slot_for_key(&key)?;

        let mut guard = slot.lock().unwrap_or_else(|e| e.into_inner());
        if self.is_closed() {
            return Err(OrgDBError::RouterClosed);
        }
        let now = (self.now)();
        if !self.refresh_interval.is_zero()
            && guard
                .checked_at
                .is_some_and(|checked| within_duration(now, checked, self.refresh_interval))
            && let Some(handle) = guard.handle.clone()
        {
            guard.last_used = Some(now);
            return Ok(handle);
        }
        self.refresh_and_get_locked(&key, &mut guard, now)
    }

    /// Closes and removes cached handles unused for longer than `idle_ttl`, returning how many
    /// handles were evicted.
    pub fn evict_idle(&self, now: Option<SystemTime>) -> usize {
        let now = now.unwrap_or_else(|| (self.now)());
        let slots = self.snapshot_slots();
        let mut evicted = 0usize;
        for slot in slots {
            let mut guard = slot.lock().unwrap_or_else(|e| e.into_inner());
            let is_idle = guard.handle.is_some()
                && guard.last_used.is_some_and(|last| {
                    now.duration_since(last)
                        .is_ok_and(|elapsed| elapsed > self.idle_ttl)
                });
            if is_idle {
                self.evict_slot_locked(&mut guard);
                evicted += 1;
            }
        }
        evicted
    }

    /// Closes every cached handle and causes all subsequent lookups to return
    /// [`OrgDBError::RouterClosed`]. Calling `close` more than once is a no-op.
    pub fn close(&self) {
        let slots = {
            let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if state.closed {
                return;
            }
            state.closed = true;
            state
                .slots
                .drain()
                .map(|(_, slot)| slot)
                .collect::<Vec<_>>()
        };

        for slot in slots {
            let mut guard = slot.lock().unwrap_or_else(|e| e.into_inner());
            self.evict_slot_locked(&mut guard);
        }
    }

    fn refresh_and_get_locked(
        &self,
        key: &str,
        slot: &mut OrgDBSlot<T>,
        now: SystemTime,
    ) -> std::result::Result<T, OrgDBError> {
        let (cred, file_digest) = match self.read_credential_file(key) {
            Ok(pair) => pair,
            Err(err) => {
                self.evict_slot_locked(slot);
                return Err(err);
            }
        };

        if slot.version == cred.credential_version
            && slot.digest == file_digest
            && let Some(handle) = slot.handle.clone()
        {
            slot.last_used = Some(now);
            slot.checked_at = Some(now);
            return Ok(handle);
        }

        let new_handle = (self.open_fn)(&cred).map_err(|err| {
            OrgDBError::Unavailable(format!("open handle for key {key:?}: {err}"))
        })?;

        if self.is_closed() {
            (self.close_fn)(new_handle);
            return Err(OrgDBError::RouterClosed);
        }

        let old_handle = slot.handle.replace(new_handle.clone());
        slot.version = cred.credential_version;
        slot.digest = file_digest;
        slot.last_used = Some(now);
        slot.checked_at = Some(now);

        if let Some(old) = old_handle {
            (self.close_fn)(old);
        }
        Ok(new_handle)
    }

    fn read_credential_file(
        &self,
        key: &str,
    ) -> std::result::Result<(OrgDatabaseCredential, [u8; 32]), OrgDBError> {
        let path = self.dir.join(format!("{key}.json"));
        let raw = fs::read(&path).map_err(|err| {
            if err.kind() == io::ErrorKind::NotFound {
                OrgDBError::Unavailable(format!("credential file missing for key {key:?}"))
            } else {
                OrgDBError::Unavailable(format!("read credential file for key {key:?}"))
            }
        })?;

        let cred: OrgDatabaseCredential = serde_json::from_slice(&raw).map_err(|_| {
            OrgDBError::Unavailable(format!("invalid credential json for key {key:?}"))
        })?;
        validate_org_database_credential(key, &cred)?;

        let sum = digest(&SHA256, &raw);
        let mut out = [0u8; 32];
        out.copy_from_slice(sum.as_ref());
        Ok((cred, out))
    }

    fn resolve_key(&self, organisation_id: &str) -> std::result::Result<String, OrgDBError> {
        if organisation_id.trim().is_empty() {
            return Err(OrgDBError::InvalidKey("empty organisation id".to_owned()));
        }
        let key = (self.key_for_organisation)(organisation_id)?;
        validate_org_database_key(&key)?;
        Ok(key)
    }

    fn slot_for_key(&self, key: &str) -> std::result::Result<Arc<Mutex<OrgDBSlot<T>>>, OrgDBError> {
        let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
        if state.closed {
            return Err(OrgDBError::RouterClosed);
        }
        let slot = state
            .slots
            .entry(key.to_owned())
            .or_insert_with(|| Arc::new(Mutex::new(OrgDBSlot::default())));
        Ok(Arc::clone(slot))
    }

    fn snapshot_slots(&self) -> Vec<Arc<Mutex<OrgDBSlot<T>>>> {
        let state = self.state.lock().unwrap_or_else(|e| e.into_inner());
        if state.closed {
            return Vec::new();
        }
        state.slots.values().cloned().collect()
    }

    fn is_closed(&self) -> bool {
        self.state.lock().unwrap_or_else(|e| e.into_inner()).closed
    }

    fn evict_slot_locked(&self, slot: &mut OrgDBSlot<T>) {
        if let Some(old) = slot.handle.take() {
            slot.version = 0;
            slot.digest = [0u8; 32];
            slot.last_used = None;
            slot.checked_at = None;
            (self.close_fn)(old);
        }
    }
}

fn validate_org_database_credential(
    expected_key: &str,
    cred: &OrgDatabaseCredential,
) -> std::result::Result<(), OrgDBError> {
    if cred.schema_version != ORG_DATABASE_SCHEMA_VERSION {
        return Err(OrgDBError::Unavailable(format!(
            "unsupported schema version {} for key {expected_key:?}",
            cred.schema_version
        )));
    }
    if cred.key != expected_key {
        return Err(OrgDBError::Unavailable(format!(
            "credential key mismatch for key {expected_key:?}"
        )));
    }
    if cred.url.trim().is_empty() {
        return Err(OrgDBError::Unavailable(format!(
            "missing database url for key {expected_key:?}"
        )));
    }
    Ok(())
}

fn default_key_for_organisation(organisation_id: &str) -> std::result::Result<String, OrgDBError> {
    validate_org_database_key(organisation_id)?;
    Ok(organisation_id.to_owned())
}

fn within_duration(now: SystemTime, earlier: SystemTime, limit: Duration) -> bool {
    match now.duration_since(earlier) {
        Ok(elapsed) => elapsed < limit,
        Err(_) => true,
    }
}

fn resolve_org_db_dir(dir: Option<&Path>) -> PathBuf {
    if let Some(path) = dir
        && !path.as_os_str().is_empty()
        && !path.to_string_lossy().trim().is_empty()
    {
        return path.to_path_buf();
    }
    if let Ok(env_dir) = std::env::var(ENV_HOSTING_DATABASE_CREDENTIALS_DIR)
        && !env_dir.trim().is_empty()
    {
        return PathBuf::from(env_dir.trim());
    }
    PathBuf::from(DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR)
}
