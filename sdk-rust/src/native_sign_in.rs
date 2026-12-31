//! One-call native sign-in for a hosted app's desktop and CLI clients, over this crate's
//! loopback [`BrowserLogin`](crate::browser_login::BrowserLogin) and RFC 8628
//! [`DeviceLogin`](crate::device::DeviceLogin) primitives.
//!
//! The app declares native sign-in and Custd publishes the registration in its discovery
//! document's `nativeSignIn` block — a second public client (no secret, PKCE, refresh
//! rotation, device grant) beside the web client. This module owns the whole session:
//! read that block, sign in (stored refresh first, then browser or device), refresh before
//! expiry, and sign out by clearing the stored credential. Tokens live in the operating
//! system's credential store by default, never in a plain file and never in memory the
//! caller must remember to persist; a caller with no keychain at runtime gets a clear
//! error before any browser opens instead of a credential silently kept in memory.

use std::collections::HashMap;
use std::fmt;
use std::net::{Ipv4Addr, TcpListener};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

mod credential_entries;
mod credential_lock;

use credential_entries::CredentialEntries;
pub use credential_lock::TokenStoreLock;
use serde::{Deserialize, Serialize};

use crate::browser_login::BrowserLogin;
use crate::device::{DeviceLogin, DeviceRefreshError, DeviceToken, SystemClock};
use crate::discovery::read_with;
use crate::transport::{Transport, TrustedRoot, UreqTransport};
use crate::{Error, HostedAppSignIn, HostedNativeSignIn, Result};

const DEFAULT_KEYRING_SERVICE: &str = "custd-sdk";
/// Larger than a real access token signed with a 4096-bit key, so the probe meets the same size
/// limits as the credential it stands for.
const PROBE_TOKEN_LENGTH: usize = 4096;
const REFRESH_SKEW: Duration = Duration::from_secs(30);
const DEFAULT_SCOPES: [&str; 3] = ["openid", "profile", "offline_access"];

/// Tokens for one native client, as stored. The access token is short-lived; the refresh
/// token rotates on every exchange, so the stored copy is always the newest one.
#[derive(Clone, Serialize, Deserialize)]
pub struct StoredTokens {
    pub access_token: String,
    pub refresh_token: Option<String>,
    /// Unix seconds at which the access token expires.
    pub expires_at_unix: u64,
}

impl fmt::Debug for StoredTokens {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("StoredTokens")
            .field("access_token", &"<redacted>")
            .field(
                "refresh_token",
                &self.refresh_token.as_ref().map(|_| "<redacted>"),
            )
            .field("expires_at_unix", &self.expires_at_unix)
            .finish()
    }
}

/// The credential-store format every Custd SDK shares.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SharedCredential<'a> {
    access_token: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    refresh_token: Option<&'a str>,
    /// Whole Unix seconds.
    expires_at: u64,
}

/// Reads [`SharedCredential`] and what each SDK stored up to v3.203.0: JavaScript kept
/// milliseconds, Python kept fractions of a second and this crate used its own names.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredCredential {
    #[serde(alias = "access_token")]
    access_token: String,
    #[serde(alias = "refresh_token")]
    refresh_token: Option<String>,
    #[serde(alias = "expires_at_unix")]
    expires_at: Option<f64>,
    expires_at_ms: Option<f64>,
}

fn encode_credential(tokens: &StoredTokens) -> serde_json::Result<String> {
    serde_json::to_string(&SharedCredential {
        access_token: &tokens.access_token,
        refresh_token: tokens.refresh_token.as_deref(),
        expires_at: tokens.expires_at_unix,
    })
}

/// A credential that cannot be read counts as signed out: the next sign-in replaces it.
fn decode_credential(encoded: &str) -> Option<StoredTokens> {
    let stored: StoredCredential = serde_json::from_str(encoded).ok()?;
    let from_ms = stored.expires_at_ms.map(|ms| ms / 1000.0);
    let expires_at = stored.expires_at.or(from_ms)?;
    if !expires_at.is_finite() || expires_at < 0.0 || expires_at > (i64::MAX as f64) {
        return None;
    }
    (!stored.access_token.is_empty()).then(|| StoredTokens {
        access_token: stored.access_token,
        refresh_token: stored.refresh_token.filter(|token| !token.is_empty()),
        expires_at_unix: expires_at as u64,
    })
}

/// Where native sign-in keeps its tokens. The default is the operating system's credential
/// store; a test or an embedding that manages its own storage can supply another.
pub trait TokenStore: Send + Sync {
    fn load(&self, account: &str) -> Result<Option<StoredTokens>>;
    fn save(&self, account: &str, tokens: &StoredTokens) -> Result<()>;
    fn clear(&self, account: &str) -> Result<()>;

    /// Waits a bounded time for the account's lock. [`NativeSignIn`] holds it while it reads the
    /// login, exchanges its refresh token and saves the answer, so no other session does the
    /// same at that moment. The default covers this process only; a store that wraps another
    /// one passes the call on.
    fn lock_account(&self, account: &str) -> Result<TokenStoreLock> {
        TokenStoreLock::in_process(account)
    }
}

/// Tokens in the operating system's credential store (macOS Keychain, Windows Credential
/// Manager, or the Linux secret service), one entry per native client id. A
/// credential too large for one entry is split across several.
#[derive(Debug, Clone)]
pub struct KeyringTokenStore {
    service: String,
}

impl Default for KeyringTokenStore {
    fn default() -> Self {
        Self::new()
    }
}

impl KeyringTokenStore {
    pub fn new() -> Self {
        Self {
            service: DEFAULT_KEYRING_SERVICE.to_owned(),
        }
    }

    pub fn with_service(service: String) -> Self {
        Self { service }
    }

    fn entry(&self, account: &str) -> keyring::Result<keyring::Entry> {
        #[cfg(target_os = "windows")]
        {
            let target = credential_entries::windows_credential_target(&self.service, account);
            return keyring::Entry::new_with_target(&target, &self.service, account);
        }
        #[cfg(not(target_os = "windows"))]
        keyring::Entry::new(&self.service, account)
    }

    #[cfg(target_os = "windows")]
    fn legacy_entry(&self, account: &str) -> keyring::Result<keyring::Entry> {
        keyring::Entry::new(&self.service, account)
    }
}

fn get_entry_password(entry: keyring::Entry) -> keyring::Result<Option<String>> {
    match entry.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(error),
    }
}

fn delete_entry_if_present(entry: keyring::Entry) -> keyring::Result<()> {
    match entry.delete_credential() {
        Err(keyring::Error::NoEntry) => Ok(()),
        result => result,
    }
}

impl CredentialEntries for KeyringTokenStore {
    fn get(&self, account: &str) -> keyring::Result<Option<String>> {
        #[cfg(target_os = "windows")]
        return credential_entries::get_with_legacy_fallback(
            || get_entry_password(self.entry(account)?),
            || get_entry_password(self.legacy_entry(account)?),
        );
        #[cfg(not(target_os = "windows"))]
        get_entry_password(self.entry(account)?)
    }

    fn set(&self, account: &str, value: &str) -> keyring::Result<()> {
        self.entry(account)?.set_password(value)
    }

    fn remove(&self, account: &str) -> keyring::Result<()> {
        delete_entry_if_present(self.entry(account)?)?;
        #[cfg(target_os = "windows")]
        delete_entry_if_present(self.legacy_entry(account)?)?;
        Ok(())
    }
}

impl TokenStore for KeyringTokenStore {
    fn load(&self, account: &str) -> Result<Option<StoredTokens>> {
        let encoded = credential_entries::load(self, account)
            .map_err(|error| Error::Transport(format!("read the credential store: {error}")))?;
        Ok(encoded.as_deref().and_then(decode_credential))
    }

    fn save(&self, account: &str, tokens: &StoredTokens) -> Result<()> {
        let encoded = encode_credential(tokens)
            .map_err(|error| Error::InvalidInput(format!("encode sign-in credential: {error}")))?;
        credential_entries::save(self, account, &encoded).map_err(|error| {
            Error::Transport(format!(
                "store the sign-in credential in the operating system credential store: {error}"
            ))
        })
    }

    fn clear(&self, account: &str) -> Result<()> {
        credential_entries::clear(self, account)
            .map_err(|error| Error::Transport(format!("clear the credential store: {error}")))
    }

    /// The lock that every Custd SDK on this machine shares for the account.
    fn lock_account(&self, account: &str) -> Result<TokenStoreLock> {
        TokenStoreLock::shared(&self.service, account)
    }
}

/// Tokens in process memory. Explicit opt-in only: the credential dies with the process and
/// is never written anywhere less protected, so `NativeSignIn` documents it as such.
#[derive(Debug, Default)]
pub struct MemoryTokenStore {
    entries: Mutex<HashMap<String, StoredTokens>>,
}

impl TokenStore for MemoryTokenStore {
    fn load(&self, account: &str) -> Result<Option<StoredTokens>> {
        let entries = self
            .entries
            .lock()
            .map_err(|_| Error::Transport("credential store lock poisoned".into()))?;
        Ok(entries.get(account).cloned())
    }

    fn save(&self, account: &str, tokens: &StoredTokens) -> Result<()> {
        let mut entries = self
            .entries
            .lock()
            .map_err(|_| Error::Transport("credential store lock poisoned".into()))?;
        entries.insert(account.to_owned(), tokens.clone());
        Ok(())
    }

    fn clear(&self, account: &str) -> Result<()> {
        let mut entries = self
            .entries
            .lock()
            .map_err(|_| Error::Transport("credential store lock poisoned".into()))?;
        entries.remove(account);
        Ok(())
    }
}

/// How [`NativeSignIn::open_with`] opens a session. The default is what [`NativeSignIn::open`] uses.
#[derive(Clone)]
pub struct NativeSignInOptions {
    /// Where the tokens are kept. The default is the operating system's credential store.
    pub store: Arc<dyn TokenStore>,
    /// Trust only this certificate authority, for the app and its sign-in service, in place of the public ones. A test
    /// can then complete a sign-in against an HTTPS server on the same machine.
    pub trusted_root: Option<TrustedRoot>,
}

impl Default for NativeSignInOptions {
    fn default() -> Self {
        Self {
            store: Arc::new(KeyringTokenStore::new()),
            trusted_root: None,
        }
    }
}

impl fmt::Debug for NativeSignInOptions {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("NativeSignInOptions")
            .field("trusted_root", &self.trusted_root)
            .finish_non_exhaustive()
    }
}

/// A native sign-in session for one hosted app: its published native client plus the store
/// its tokens live in.
pub struct NativeSignIn {
    native: HostedNativeSignIn,
    store: Arc<dyn TokenStore>,
    transport: UreqTransport,
}

impl NativeSignIn {
    /// Reads the app's discovery document at `app_origin` and opens its native sign-in
    /// session with the operating system's credential store.
    pub fn open(app_origin: &str) -> Result<Self> {
        Self::open_with(app_origin, NativeSignInOptions::default())
    }

    /// Opens the session with an explicit token store (the memory store is for tests and
    /// embeddings that own their storage).
    pub fn with_store(app_origin: &str, store: Arc<dyn TokenStore>) -> Result<Self> {
        let trusted_root = None;
        Self::open_with(
            app_origin,
            NativeSignInOptions {
                store,
                trusted_root,
            },
        )
    }

    /// Opens the session with an explicit token store, trusted certificate authority or both.
    pub fn open_with(app_origin: &str, options: NativeSignInOptions) -> Result<Self> {
        validate_https_origin(app_origin)?;
        let transport = UreqTransport::trusting(options.trusted_root.as_ref());
        let discovery = read_with(&transport, app_origin)?;
        let native = discovery.native_sign_in.ok_or_else(|| {
            Error::InvalidInput(format!(
                "the app at {app_origin} has no native sign-in declared"
            ))
        })?;
        Ok(Self {
            native,
            store: options.store,
            transport,
        })
    }

    /// Builds the session from an already-read native registration.
    pub fn from_native(native: HostedNativeSignIn, store: Arc<dyn TokenStore>) -> Self {
        Self::from_native_with(
            native,
            NativeSignInOptions {
                store,
                trusted_root: None,
            },
        )
    }

    /// [`Self::from_native`] with the options of [`Self::open_with`].
    pub fn from_native_with(native: HostedNativeSignIn, options: NativeSignInOptions) -> Self {
        let transport = UreqTransport::trusting(options.trusted_root.as_ref());
        Self {
            native,
            store: options.store,
            transport,
        }
    }

    /// The published native registration this session signs in with.
    pub fn registration(&self) -> &HostedNativeSignIn {
        &self.native
    }

    fn account(&self) -> &str {
        &self.native.client_id
    }

    fn probe_account(&self) -> String {
        format!("{}-probe", self.account())
    }

    fn scopes(&self) -> Vec<String> {
        DEFAULT_SCOPES
            .iter()
            .map(|scope| scope.to_string())
            .collect()
    }

    /// Ensures a usable session exists. A stored refresh token is exchanged first; only
    /// when there is none does the browser flow run — the caller opens `announce_url` in
    /// the system browser. On a machine with no browser, call
    /// [`Self::sign_in_device`] instead.
    pub fn sign_in(&self, announce_url: impl FnOnce(&str)) -> Result<String> {
        self.sign_in_with(&self.transport, announce_url)
    }

    /// Device-code sign-in for machines with no browser: the caller shows the instructions
    /// (verification address and user code) and the person approves them anywhere.
    pub fn sign_in_device(
        &self,
        announce: impl FnOnce(&crate::DeviceInstructions),
    ) -> Result<String> {
        self.sign_in_device_with(&self.transport, &SystemClock, announce)
    }

    fn sign_in_device_with(
        &self,
        transport: &dyn Transport,
        clock: &dyn crate::device::Clock,
        announce: impl FnOnce(&crate::DeviceInstructions),
    ) -> Result<String> {
        {
            let _lock = self.store.lock_account(self.account())?;
            self.probe_store()?;
        }
        let published_endpoint = Some(self.native.device_endpoint.as_str());
        let token = self
            .device_login()
            .run_with(transport, clock, published_endpoint, announce)?;
        self.store_sign_in(&token)
    }

    fn sign_in_with(
        &self,
        transport: &dyn Transport,
        announce_url: impl FnOnce(&str),
    ) -> Result<String> {
        if let Some(access_token) = self.try_refresh_for_sign_in(transport)? {
            return Ok(access_token);
        }
        let (listener, redirect) = bind_loopback_redirect()?;
        let web = HostedAppSignIn {
            issuer: self.native.issuer.clone(),
            authorization_endpoint: self.native.authorization_endpoint.clone(),
            token_endpoint: self.native.token_endpoint.clone(),
            end_session_endpoint: self.native.end_session_endpoint.clone(),
            client_id: self.native.client_id.clone(),
            audience: self.native.audience.clone(),
            redirect_uri: redirect.clone(),
            post_logout_redirect_uri: redirect.clone(),
        };
        let token = BrowserLogin::new(&web, redirect, self.scopes()).run_with_listener(
            transport,
            listener,
            std::time::Duration::from_secs(180),
            announce_url,
        )?;
        self.store_sign_in(&token)
    }

    /// The current access token, refreshed first when it is expired or about to be.
    /// Errors when nobody is signed in; call [`Self::sign_in`] then.
    pub fn access_token(&self) -> Result<String> {
        self.access_token_with(&self.transport)
    }

    fn access_token_with(&self, transport: &dyn Transport) -> Result<String> {
        if let Some(stored) = self.store.load(self.account())? {
            if !self.expiring(&stored) {
                return Ok(stored.access_token);
            }
        } else {
            return Err(not_signed_in());
        }
        let _lock = self.store.lock_account(self.account())?;
        // Another session may have refreshed or signed out while this one waited.
        let stored = self.store.load(self.account())?.ok_or_else(not_signed_in)?;
        if !self.expiring(&stored) {
            return Ok(stored.access_token);
        }
        let refresh_token = stored
            .refresh_token
            .clone()
            .filter(|rt| !rt.is_empty())
            .ok_or_else(not_signed_in)?;
        match self.refresh_stored(transport, &stored, &refresh_token)? {
            RefreshOutcome::AccessToken(token) => Ok(token),
            RefreshOutcome::InvalidGrant => {
                Err(map_refresh_error(DeviceRefreshError::InvalidGrant))
            }
            RefreshOutcome::SignedOut => Err(not_signed_in()),
        }
    }

    fn try_refresh_for_sign_in(&self, transport: &dyn Transport) -> Result<Option<String>> {
        let _lock = self.store.lock_account(self.account())?;
        self.probe_store()?;
        let Some(stored) = self.store.load(self.account())? else {
            return Ok(None);
        };
        let Some(refresh_token) = stored.refresh_token.as_deref().filter(|rt| !rt.is_empty())
        else {
            return Ok(None);
        };
        match self.refresh_stored(transport, &stored, refresh_token)? {
            RefreshOutcome::AccessToken(token) => Ok(Some(token)),
            RefreshOutcome::InvalidGrant | RefreshOutcome::SignedOut => Ok(None),
        }
    }

    /// Whether a credential is stored. It may still be expired; `access_token` refreshes it.
    pub fn is_signed_in(&self) -> Result<bool> {
        Ok(self.store.load(self.account())?.is_some())
    }

    /// Signs out: clears the stored credential. The refresh token can no longer be used,
    /// and ending the provider's session is the ordinary end-session redirect, not this.
    pub fn sign_out(&self) -> Result<()> {
        let _lock = self.store.lock_account(self.account())?;
        self.store.clear(self.account())
    }

    fn device_login(&self) -> DeviceLogin {
        DeviceLogin {
            issuer_url: self.native.issuer.clone(),
            client_id: self.native.client_id.clone(),
            scopes: self.scopes(),
            audience: Some(self.native.audience.clone()),
        }
    }

    /// Exchanges the attempted login's refresh token, with the lock held. The answer is saved
    /// only over that same login: a version of this SDK without the lock may have signed out or
    /// signed in meanwhile.
    fn refresh_stored(
        &self,
        transport: &dyn Transport,
        attempted: &StoredTokens,
        attempted_refresh_token: &str,
    ) -> Result<RefreshOutcome> {
        let refreshed = match self
            .device_login()
            .refresh_with(transport, attempted_refresh_token)
        {
            Ok(token) => Some(token),
            Err(DeviceRefreshError::InvalidGrant) => None,
            Err(error) => return Err(map_refresh_error(error)),
        };
        let latest = self.store.load(self.account())?;
        let unchanged = latest
            .as_ref()
            .is_some_and(|latest| latest.refresh_token.as_deref() == Some(attempted_refresh_token));
        if let Some(token) = refreshed.as_ref().filter(|_| unchanged) {
            return self.store_token(token).map(RefreshOutcome::AccessToken);
        }
        if let Some(latest) =
            latest.filter(|latest| self.was_refreshed_elsewhere(attempted, latest))
        {
            return Ok(RefreshOutcome::AccessToken(latest.access_token));
        }
        if refreshed.is_some() {
            return Ok(RefreshOutcome::SignedOut);
        }
        if unchanged {
            self.store.clear(self.account())?;
        }
        Ok(RefreshOutcome::InvalidGrant)
    }

    fn was_refreshed_elsewhere(&self, attempted: &StoredTokens, reloaded: &StoredTokens) -> bool {
        if reloaded.access_token.is_empty() {
            return false;
        }
        let rotated = reloaded
            .refresh_token
            .as_deref()
            .is_some_and(|rt| !rt.is_empty() && Some(rt) != attempted.refresh_token.as_deref());
        if rotated {
            return true;
        }
        reloaded.access_token != attempted.access_token && !self.expiring(reloaded)
    }

    fn expiring(&self, stored: &StoredTokens) -> bool {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default();
        Duration::from_secs(stored.expires_at_unix) <= now + REFRESH_SKEW
    }

    /// Stores the login of a finished browser or device sign-in.
    fn store_sign_in(&self, token: &DeviceToken) -> Result<String> {
        let _lock = self.store.lock_account(self.account())?;
        self.store_token(token)
    }

    fn store_token(&self, token: &DeviceToken) -> Result<String> {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default();
        let stored = StoredTokens {
            access_token: token.access_token.clone(),
            refresh_token: token.refresh_token.clone(),
            expires_at_unix: (now + token.expires_in).as_secs(),
        };
        self.store.save(self.account(), &stored)?;
        Ok(stored.access_token)
    }

    /// Fails before any browser opens when this machine has no usable credential store, so
    /// a sign-in never ends with a token that has nowhere safe to live. Uses a dedicated
    /// probe entry so probing never touches or overwrites a concurrent login.
    fn probe_store(&self) -> Result<()> {
        let probe_account = self.probe_account();
        let _ = self.store.load(&probe_account)?;
        let probe = StoredTokens {
            access_token: format!("probe{}", "-".repeat(PROBE_TOKEN_LENGTH)),
            refresh_token: None,
            expires_at_unix: 0,
        };
        self.store.save(&probe_account, &probe)?;
        self.store.clear(&probe_account)
    }
}

enum RefreshOutcome {
    AccessToken(String),
    InvalidGrant,
    /// Someone signed out while the exchange was running.
    SignedOut,
}

fn not_signed_in() -> Error {
    Error::InvalidInput("not signed in: call sign_in first".into())
}

fn map_refresh_error(error: DeviceRefreshError) -> Error {
    match error {
        DeviceRefreshError::Discovery(inner) => inner,
        DeviceRefreshError::Unavailable | DeviceRefreshError::Unconfirmed => {
            Error::Transport(format!("refresh sign-in credential: {error}"))
        }
        DeviceRefreshError::InvalidGrant
        | DeviceRefreshError::MissingToken
        | DeviceRefreshError::Rejected { .. } => {
            Error::InvalidInput(format!("refresh sign-in credential: {error}"))
        }
    }
}

fn validate_https_origin(app_origin: &str) -> Result<()> {
    url::Url::parse(app_origin)
        .ok()
        .filter(|url| {
            url.scheme() == "https"
                && url.host_str().is_some()
                && url.username().is_empty()
                && url.password().is_none()
                && url.query().is_none()
                && url.fragment().is_none()
        })
        .map(|_| ())
        .ok_or_else(|| {
            Error::InvalidInput(
                "app origin must be an HTTPS URL without credentials, query or fragment".into(),
            )
        })
}

/// Binds a free loopback port and returns the bound listener together with the callback URL, so
/// the port is never dropped and rebound before the browser callback arrives.
fn bind_loopback_redirect() -> Result<(TcpListener, String)> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
        .map_err(|error| Error::Transport(format!("listen on loopback: {error}")))?;
    let port = listener
        .local_addr()
        .map_err(|error| Error::Transport(format!("loopback address: {error}")))?
        .port();
    Ok((listener, format!("http://localhost:{port}/callback")))
}

#[cfg(test)]
mod tests;
