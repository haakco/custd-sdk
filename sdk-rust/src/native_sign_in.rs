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
use std::net::Ipv4Addr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

mod credential_entries;

use credential_entries::CredentialEntries;
use serde::{Deserialize, Serialize};

use crate::browser_login::BrowserLogin;
use crate::device::{DeviceLogin, DeviceRefreshError, DeviceToken, SystemClock};
use crate::discovery::read_hosted_app_discovery;
use crate::transport::{Transport, UreqTransport};
use crate::{Error, HostedAppSignIn, HostedNativeSignIn, Result};

const DEFAULT_KEYRING_SERVICE: &str = "custd-sdk";
/// Larger than a real access token signed with a 4096-bit key, so the probe meets the same size
/// limits as the credential it stands for.
const PROBE_TOKEN_LENGTH: usize = 4096;
const REFRESH_SKEW: Duration = Duration::from_secs(30);
const DEFAULT_SCOPES: [&str; 3] = ["openid", "profile", "offline_access"];

/// Tokens for one native client, as stored. The access token is short-lived; the refresh
/// token rotates on every exchange, so the stored copy is always the newest one.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredTokens {
    pub access_token: String,
    pub refresh_token: Option<String>,
    /// Unix seconds at which the access token expires.
    pub expires_at_unix: u64,
}

/// Where native sign-in keeps its tokens. The default is the operating system's credential
/// store; a test or an embedding that manages its own storage can supply another.
pub trait TokenStore: Send + Sync {
    fn load(&self, account: &str) -> Result<Option<StoredTokens>>;
    fn save(&self, account: &str, tokens: &StoredTokens) -> Result<()>;
    fn clear(&self, account: &str) -> Result<()>;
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
        keyring::Entry::new(&self.service, account)
    }
}

impl CredentialEntries for KeyringTokenStore {
    fn get(&self, account: &str) -> keyring::Result<Option<String>> {
        match self.entry(account)?.get_password() {
            Ok(value) => Ok(Some(value)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(error) => Err(error),
        }
    }

    fn set(&self, account: &str, value: &str) -> keyring::Result<()> {
        self.entry(account)?.set_password(value)
    }

    fn remove(&self, account: &str) -> keyring::Result<()> {
        match self.entry(account)?.delete_credential() {
            Err(keyring::Error::NoEntry) => Ok(()),
            result => result,
        }
    }
}

impl TokenStore for KeyringTokenStore {
    fn load(&self, account: &str) -> Result<Option<StoredTokens>> {
        credential_entries::load(self, account)
            .map_err(|error| Error::Transport(format!("read the credential store: {error}")))?
            .map(|encoded| serde_json::from_str(&encoded))
            .transpose()
            .map_err(|error| Error::Decode(format!("stored sign-in credential: {error}")))
    }

    fn save(&self, account: &str, tokens: &StoredTokens) -> Result<()> {
        let encoded = serde_json::to_string(tokens)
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

/// A native sign-in session for one hosted app: its published native client plus the store
/// its tokens live in.
pub struct NativeSignIn {
    native: HostedNativeSignIn,
    store: Arc<dyn TokenStore>,
    refresh_lock: Mutex<()>,
}

impl NativeSignIn {
    /// Reads the app's discovery document at `app_origin` and opens its native sign-in
    /// session with the operating system's credential store.
    pub fn open(app_origin: &str) -> Result<Self> {
        Self::with_store(app_origin, Arc::new(KeyringTokenStore::new()))
    }

    /// Opens the session with an explicit token store (the memory store is for tests and
    /// embeddings that own their storage).
    pub fn with_store(app_origin: &str, store: Arc<dyn TokenStore>) -> Result<Self> {
        let discovery = read_hosted_app_discovery(app_origin)?;
        let native = discovery.native_sign_in.ok_or_else(|| {
            Error::InvalidInput(format!(
                "the app at {app_origin} has no native sign-in declared"
            ))
        })?;
        Ok(Self::from_native(native, store))
    }

    /// Builds the session from an already-read native registration.
    pub fn from_native(native: HostedNativeSignIn, store: Arc<dyn TokenStore>) -> Self {
        Self {
            native,
            store,
            refresh_lock: Mutex::new(()),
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
        self.sign_in_with(&UreqTransport::new(), announce_url)
    }

    /// Device-code sign-in for machines with no browser: the caller shows the instructions
    /// (verification address and user code) and the person approves them anywhere.
    pub fn sign_in_device(
        &self,
        announce: impl FnOnce(&crate::DeviceInstructions),
    ) -> Result<String> {
        self.sign_in_device_with(&UreqTransport::new(), &SystemClock, announce)
    }

    fn sign_in_device_with(
        &self,
        transport: &dyn Transport,
        clock: &dyn crate::device::Clock,
        announce: impl FnOnce(&crate::DeviceInstructions),
    ) -> Result<String> {
        self.probe_store()?;
        let token = self.device_login().run_with(transport, clock, announce)?;
        self.store_token(&token)
    }

    fn sign_in_with(
        &self,
        transport: &dyn Transport,
        announce_url: impl FnOnce(&str),
    ) -> Result<String> {
        self.probe_store()?;
        if let Some(access_token) = self.try_refresh_for_sign_in(transport)? {
            return Ok(access_token);
        }
        let redirect = loopback_redirect()?;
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
        let token = BrowserLogin::new(&web, redirect, self.scopes()).run_with(
            transport,
            std::time::Duration::from_secs(180),
            announce_url,
        )?;
        self.store_token(&token)
    }

    /// The current access token, refreshed first when it is expired or about to be.
    /// Errors when nobody is signed in; call [`Self::sign_in`] then.
    pub fn access_token(&self) -> Result<String> {
        self.access_token_with(&UreqTransport::new())
    }

    fn access_token_with(&self, transport: &dyn Transport) -> Result<String> {
        if let Some(stored) = self.store.load(self.account())? {
            if !self.expiring(&stored) {
                return Ok(stored.access_token);
            }
        } else {
            return Err(Error::InvalidInput(
                "not signed in: call sign_in first".into(),
            ));
        }
        let _guard = self
            .refresh_lock
            .lock()
            .map_err(|_| Error::Transport("sign-in refresh lock poisoned".into()))?;
        // Another caller in this process may have refreshed while this one waited.
        let stored = self
            .store
            .load(self.account())?
            .ok_or_else(|| Error::InvalidInput("not signed in: call sign_in first".into()))?;
        if !self.expiring(&stored) {
            return Ok(stored.access_token);
        }
        let refresh_token = stored
            .refresh_token
            .clone()
            .filter(|rt| !rt.is_empty())
            .ok_or_else(|| Error::InvalidInput("not signed in: call sign_in first".into()))?;
        match self.refresh_stored(transport, &stored, &refresh_token)? {
            RefreshOutcome::AccessToken(token) => Ok(token),
            RefreshOutcome::InvalidGrant => {
                Err(map_refresh_error(DeviceRefreshError::InvalidGrant))
            }
        }
    }

    fn try_refresh_for_sign_in(&self, transport: &dyn Transport) -> Result<Option<String>> {
        let _guard = self
            .refresh_lock
            .lock()
            .map_err(|_| Error::Transport("sign-in refresh lock poisoned".into()))?;
        let Some(stored) = self.store.load(self.account())? else {
            return Ok(None);
        };
        let Some(refresh_token) = stored.refresh_token.as_deref().filter(|rt| !rt.is_empty())
        else {
            return Ok(None);
        };
        match self.refresh_stored(transport, &stored, refresh_token)? {
            RefreshOutcome::AccessToken(token) => Ok(Some(token)),
            RefreshOutcome::InvalidGrant => Ok(None),
        }
    }

    /// Whether a credential is stored. It may still be expired; `access_token` refreshes it.
    pub fn is_signed_in(&self) -> Result<bool> {
        Ok(self.store.load(self.account())?.is_some())
    }

    /// Signs out: clears the stored credential. The refresh token can no longer be used,
    /// and ending the provider's session is the ordinary end-session redirect, not this.
    pub fn sign_out(&self) -> Result<()> {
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

    fn refresh_stored(
        &self,
        transport: &dyn Transport,
        attempted: &StoredTokens,
        attempted_refresh_token: &str,
    ) -> Result<RefreshOutcome> {
        match self
            .device_login()
            .refresh_with(transport, attempted_refresh_token)
        {
            Ok(token) => self.store_token(&token).map(RefreshOutcome::AccessToken),
            Err(DeviceRefreshError::InvalidGrant) => {
                if let Some(reloaded) = self.store.load(self.account())? {
                    if self.was_refreshed_elsewhere(attempted, &reloaded) {
                        return Ok(RefreshOutcome::AccessToken(reloaded.access_token));
                    }
                    if reloaded.refresh_token.as_deref() == Some(attempted_refresh_token) {
                        self.store.clear(self.account())?;
                    }
                }
                Ok(RefreshOutcome::InvalidGrant)
            }
            Err(error) => Err(map_refresh_error(error)),
        }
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

/// A free loopback port as this app's registered-any-port callback. The provider matches the
/// port-less registration on any port, so the helper chooses the port; the tiny rebind race
/// is the same trade every loopback client makes.
fn loopback_redirect() -> Result<String> {
    let listener = std::net::TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
        .map_err(|error| Error::Transport(format!("listen on loopback: {error}")))?;
    let port = listener
        .local_addr()
        .map_err(|error| Error::Transport(format!("loopback address: {error}")))?
        .port();
    Ok(format!("http://localhost:{port}/callback"))
}

#[cfg(test)]
mod tests;
