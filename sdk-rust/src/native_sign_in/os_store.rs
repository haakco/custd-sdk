//! The operating system's credential store, searched the way every release of this crate has.
//!
//! Releases up to 3.232.0 used `keyring` 3.6, so its entry names and search attributes are a
//! stored format: a sign-in saved by one of them is still read, replaced and removed.
//!
//! - macOS and iOS: a generic password named by service and account.
//! - Windows: the target `{service}:{account}`, which the Custd SDKs share, then the target
//!   `{account}.{service}` that this crate once wrote.
//! - Secret Service: the attributes `service`, `username` and `target=default`, then `service`
//!   and `username` alone, as the other Custd SDKs and old releases of `keyring` wrote them.

use std::collections::HashMap;
use std::sync::Arc;

use keyring_core::{CredentialStore, Entry, Error, Result};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Platform {
    Apple,
    Windows,
    SecretService,
}

impl Platform {
    pub(super) const CURRENT: Self = if cfg!(target_os = "windows") {
        Self::Windows
    } else if cfg!(target_vendor = "apple") {
        Self::Apple
    } else {
        Self::SecretService
    };
}

#[cfg(target_os = "macos")]
pub(super) fn open() -> Result<Arc<CredentialStore>> {
    let store: Arc<CredentialStore> = apple_native_keyring_store::keychain::Store::new()?;
    Ok(store)
}

#[cfg(target_os = "ios")]
pub(super) fn open() -> Result<Arc<CredentialStore>> {
    let store: Arc<CredentialStore> = apple_native_keyring_store::protected::Store::new()?;
    Ok(store)
}

#[cfg(target_os = "windows")]
pub(super) fn open() -> Result<Arc<CredentialStore>> {
    let store: Arc<CredentialStore> = windows_native_keyring_store::Store::new()?;
    Ok(store)
}

#[cfg(any(target_os = "linux", target_os = "freebsd", target_os = "openbsd"))]
pub(super) fn open() -> Result<Arc<CredentialStore>> {
    let store: Arc<CredentialStore> = zbus_secret_service_keyring_store::Store::new()?;
    Ok(store)
}

#[cfg(not(any(
    target_os = "macos",
    target_os = "ios",
    target_os = "windows",
    target_os = "linux",
    target_os = "freebsd",
    target_os = "openbsd"
)))]
pub(super) fn open() -> Result<Arc<CredentialStore>> {
    Err(Error::NotSupportedByStore(
        "this operating system has no supported credential store".to_owned(),
    ))
}

/// The entries that can hold one account's value.
pub(super) struct OsEntries<'a> {
    platform: Platform,
    account: &'a str,
    /// Where a new value goes.
    canonical: Entry,
    /// Where an earlier release or another SDK may have put it.
    fallback: Option<Entry>,
}

impl<'a> OsEntries<'a> {
    pub(super) fn find(
        store: &CredentialStore,
        platform: Platform,
        service: &str,
        account: &'a str,
    ) -> Result<Self> {
        // The same name as `github.com/zalando/go-keyring` gives a Windows credential.
        let windows_target = format!("{service}:{account}");
        let target = match platform {
            Platform::Apple => None,
            Platform::Windows => Some(windows_target.as_str()),
            Platform::SecretService => Some("default"),
        };
        let modifiers = target.map(|target| HashMap::from([("target", target)]));
        let canonical = store.build(service, account, modifiers.as_ref())?;
        let fallback = target
            .map(|_| store.build(service, account, None))
            .transpose()?;
        Ok(Self {
            platform,
            account,
            canonical,
            fallback,
        })
    }

    pub(super) fn get(&self) -> Result<Option<String>> {
        match (read(&self.canonical)?, &self.fallback) {
            (None, Some(fallback)) => read(fallback),
            (value, _) => Ok(value),
        }
    }

    pub(super) fn set(&self, value: &str) -> Result<()> {
        self.writable()?.set_password(value)?;
        if self.platform == Platform::Windows {
            self.name_account()?;
        }
        Ok(())
    }

    pub(super) fn remove(&self) -> Result<()> {
        delete_if_present(&self.canonical)?;
        self.fallback.as_ref().map_or(Ok(()), delete_if_present)
    }

    /// A Secret Service item found by the fallback is replaced where it is, so the SDK that
    /// wrote it reads the new value. Windows always writes the shared name.
    fn writable(&self) -> Result<&Entry> {
        let Some(fallback) = &self.fallback else {
            return Ok(&self.canonical);
        };
        let keeps_fallback = self.platform == Platform::SecretService
            && read(&self.canonical)?.is_none()
            && read(fallback)?.is_some();
        Ok(if keeps_fallback {
            fallback
        } else {
            &self.canonical
        })
    }

    /// The Windows store leaves the user name of a credential with its own target empty.
    fn name_account(&self) -> Result<()> {
        let attributes = self.canonical.get_attributes()?;
        if attributes.get("username").map(String::as_str) == Some(self.account) {
            return Ok(());
        }
        self.canonical
            .update_attributes(&HashMap::from([("username", self.account)]))
    }
}

fn read(entry: &Entry) -> Result<Option<String>> {
    match entry.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(Error::NoEntry) => Ok(None),
        Err(error) => Err(error),
    }
}

fn delete_if_present(entry: &Entry) -> Result<()> {
    match entry.delete_credential() {
        Err(Error::NoEntry) => Ok(()),
        result => result,
    }
}

#[cfg(test)]
mod tests;
