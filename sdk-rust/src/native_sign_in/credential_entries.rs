//! One sign-in credential kept in a credential store whose entries have a size limit.
//!
//! Windows Credential Manager allows 2560 bytes for one entry, which is 1280 characters for the
//! stores that write UTF-16. A token signed with a 4096-bit key is larger, so a large credential
//! is split across numbered part entries.
//!
//! The account's own entry is the commit point. It holds either the credential itself or a
//! manifest naming a slot and the checksum of its parts. A save writes the slot the manifest does
//! not name and only then replaces the manifest, so a crash at any moment leaves the old
//! credential or the new one, never a mix.
//!
//! Savers hold the account's lock ([`super::credential_lock`]). Version 3.203.0 has no lock and
//! may be writing either of its slots at any moment, so a save never writes or removes those;
//! only clearing the credential does.

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use ring::digest::{SHA256, digest};
use serde::{Deserialize, Serialize};

const MAX_ENTRY_LENGTH: usize = 1200;
const SLOTS: [&str; 2] = ["c", "d"];
const LEGACY_SLOTS: [&str; 2] = ["a", "b"];
/// Covers a load that meets another process replacing the credential.
const LOAD_ATTEMPTS: usize = 3;
const GO_KEYRING_BASE64_PREFIX: &str = "go-keyring-base64:";
const GO_KEYRING_HEX_PREFIX: &str = "go-keyring-encoded:";

/// Unwraps values written by `github.com/zalando/go-keyring` on macOS.
fn unwrap_go_keyring_value(raw: String) -> String {
    if let Some(encoded) = raw.strip_prefix(GO_KEYRING_BASE64_PREFIX) {
        if let Some(text) = STANDARD
            .decode(encoded)
            .ok()
            .and_then(|bytes| String::from_utf8(bytes).ok())
        {
            return text;
        }
        return raw;
    }
    if let Some(encoded) = raw.strip_prefix(GO_KEYRING_HEX_PREFIX) {
        if let Some(text) = decode_hex(encoded).and_then(|bytes| String::from_utf8(bytes).ok()) {
            return text;
        }
        return raw;
    }
    raw
}

fn decode_hex(encoded: &str) -> Option<Vec<u8>> {
    if !encoded.len().is_multiple_of(2) {
        return None;
    }
    (0..encoded.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&encoded[i..i + 2], 16).ok())
        .collect()
}

/// The entries of one credential store service. `get` answers `None` for a missing entry, and
/// removing a missing entry succeeds.
pub(super) trait CredentialEntries {
    fn get(&self, account: &str) -> keyring::Result<Option<String>>;
    fn set(&self, account: &str, value: &str) -> keyring::Result<()>;
    fn remove(&self, account: &str) -> keyring::Result<()>;
}

#[derive(Serialize, Deserialize)]
struct Manifest {
    slot: String,
    parts: usize,
    sha256: String,
}

/// The stored credential. One whose parts are missing or do not match their checksum counts as
/// not stored: the person signs in again, which replaces it.
pub(super) fn load(
    entries: &impl CredentialEntries,
    account: &str,
) -> keyring::Result<Option<String>> {
    for _ in 0..LOAD_ATTEMPTS {
        let Some(stored) = entries.get(account)?.map(unwrap_go_keyring_value) else {
            return Ok(None);
        };
        let Some(manifest) = parse_manifest(&stored) else {
            return Ok(Some(stored));
        };
        if let Some(credential) = join_parts(entries, account, &manifest)? {
            return Ok(Some(credential));
        }
    }
    Ok(None)
}

/// Replaces the stored credential.
pub(super) fn save(
    entries: &impl CredentialEntries,
    account: &str,
    credential: &str,
) -> keyring::Result<()> {
    if credential.len() <= MAX_ENTRY_LENGTH {
        entries.set(account, credential)?;
        remove_replaced(entries, account, &SLOTS);
        return Ok(());
    }
    let current = entries
        .get(account)?
        .map(unwrap_go_keyring_value)
        .and_then(|stored| parse_manifest(&stored));
    let [first, second] = SLOTS;
    let (slot, replaced) = match current {
        Some(manifest) if manifest.slot == first => (second, first),
        _ => (first, second),
    };
    let manifest = write_parts(entries, account, slot, credential)?;
    entries.set(account, &manifest)?;
    remove_replaced(entries, account, &[replaced]);
    Ok(())
}

/// Removes the credential and every part of it.
pub(super) fn clear(entries: &impl CredentialEntries, account: &str) -> keyring::Result<()> {
    entries.remove(account)?;
    SLOTS
        .iter()
        .chain(&LEGACY_SLOTS)
        .try_for_each(|slot| clear_slot(entries, account, slot))
}

fn parse_manifest(stored: &str) -> Option<Manifest> {
    serde_json::from_str(stored).ok()
}

fn join_parts(
    entries: &impl CredentialEntries,
    account: &str,
    manifest: &Manifest,
) -> keyring::Result<Option<String>> {
    let mut encoded = String::new();
    for index in 0..manifest.parts {
        let Some(part) = entries
            .get(&part_account(account, &manifest.slot, index))?
            .map(unwrap_go_keyring_value)
        else {
            return Ok(None);
        };
        encoded.push_str(&part);
    }
    if checksum(&encoded) != manifest.sha256 {
        return Ok(None);
    }
    Ok(STANDARD
        .decode(encoded)
        .ok()
        .and_then(|bytes| String::from_utf8(bytes).ok()))
}

/// Fills one slot and returns the manifest that commits it.
fn write_parts(
    entries: &impl CredentialEntries,
    account: &str,
    slot: &str,
    credential: &str,
) -> keyring::Result<String> {
    let encoded = STANDARD.encode(credential);
    let mut rest = encoded.as_str();
    let mut parts = 0;
    while !rest.is_empty() {
        // Base64 is ASCII, so any length is a character boundary.
        let (part, remaining) = rest.split_at(rest.len().min(MAX_ENTRY_LENGTH));
        entries.set(&part_account(account, slot, parts), part)?;
        rest = remaining;
        parts += 1;
    }
    let manifest = Manifest {
        slot: slot.to_owned(),
        parts,
        sha256: checksum(&encoded),
    };
    serde_json::to_string(&manifest)
        .map_err(|error| keyring::Error::PlatformFailure(Box::new(error)))
}

/// Tidies up after a committed save. The new credential is already stored, so a failure here
/// must not fail the sign-in; the next save or clear removes what is left.
fn remove_replaced(entries: &impl CredentialEntries, account: &str, slots: &[&str]) {
    for slot in slots {
        let _ = clear_slot(entries, account, slot);
    }
}

/// Removes the last part first, so an interrupted clear never leaves a gap that would hide the
/// remaining parts from the next one.
fn clear_slot(entries: &impl CredentialEntries, account: &str, slot: &str) -> keyring::Result<()> {
    let mut count = 0;
    while entries.get(&part_account(account, slot, count))?.is_some() {
        count += 1;
    }
    (0..count)
        .rev()
        .try_for_each(|index| entries.remove(&part_account(account, slot, index)))
}

fn part_account(account: &str, slot: &str, index: usize) -> String {
    format!("{account}#{slot}#{index}")
}

/// Canonical Windows Credential Manager target name shared by every Custd SDK.
/// Matches `github.com/zalando/go-keyring`, which always uses `{service}:{account}`.
#[cfg(any(target_os = "windows", test))]
pub(super) fn windows_credential_target(service: &str, account: &str) -> String {
    format!("{service}:{account}")
}

/// Reads the canonical entry first and falls back to the legacy entry when absent.
#[cfg(any(target_os = "windows", test))]
pub(super) fn get_with_legacy_fallback(
    canonical: impl FnOnce() -> keyring::Result<Option<String>>,
    legacy: impl FnOnce() -> keyring::Result<Option<String>>,
) -> keyring::Result<Option<String>> {
    match canonical()? {
        Some(value) => Ok(Some(value)),
        None => legacy(),
    }
}

fn checksum(encoded: &str) -> String {
    digest(&SHA256, encoded.as_bytes())
        .as_ref()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use std::cell::{Cell, RefCell};
    use std::collections::HashMap;

    use super::*;

    const ACCOUNT: &str = "client";

    /// A credential store with the Windows size limit for UTF-16 entries that can stop at one
    /// write, as a crash would.
    #[derive(Default)]
    struct LimitedEntries {
        values: RefCell<HashMap<String, String>>,
        writes: Cell<usize>,
        stop_at: Cell<usize>,
    }

    impl LimitedEntries {
        fn count_write(&self) -> keyring::Result<()> {
            self.writes.set(self.writes.get() + 1);
            if self.stop_at.get() > 0 && self.writes.get() >= self.stop_at.get() {
                return Err(keyring::Error::Invalid("store".into(), "stopped".into()));
            }
            Ok(())
        }
    }

    impl CredentialEntries for LimitedEntries {
        fn get(&self, account: &str) -> keyring::Result<Option<String>> {
            Ok(self.values.borrow().get(account).cloned())
        }

        fn set(&self, account: &str, value: &str) -> keyring::Result<()> {
            if value.encode_utf16().count() * 2 > 2560 {
                return Err(keyring::Error::TooLong(
                    "password encoded as UTF-16".into(),
                    2560,
                ));
            }
            self.count_write()?;
            self.values
                .borrow_mut()
                .insert(account.to_owned(), value.to_owned());
            Ok(())
        }

        fn remove(&self, account: &str) -> keyring::Result<()> {
            self.count_write()?;
            self.values.borrow_mut().remove(account);
            Ok(())
        }
    }

    fn large(letter: &str) -> String {
        letter.repeat(5000)
    }

    fn assert_loads(entries: &LimitedEntries, want: &str) {
        assert!(load(entries, ACCOUNT).unwrap().as_deref() == Some(want));
    }

    #[test]
    fn large_credential_fits_the_limit_and_is_replaced_and_cleared() {
        let entries = LimitedEntries::default();
        for credential in [large("a"), large("b"), large("é"), "small".to_owned()] {
            save(&entries, ACCOUNT, &credential).unwrap();
            assert_loads(&entries, &credential);
        }
        assert_eq!(entries.values.borrow().len(), 1);

        save(&entries, ACCOUNT, &large("a")).unwrap();
        clear(&entries, ACCOUNT).unwrap();
        assert!(entries.values.borrow().is_empty());
    }

    #[test]
    fn single_entry_from_an_earlier_version_still_reads() {
        let entries = LimitedEntries::default();
        entries
            .values
            .borrow_mut()
            .insert(ACCOUNT.to_owned(), large("a"));
        assert_loads(&entries, &large("a"));
    }

    #[test]
    fn interrupted_save_keeps_a_whole_credential_and_clear_removes_every_part() {
        let saved = LimitedEntries::default();
        save(&saved, ACCOUNT, &large("a")).unwrap();
        for stop_at in 1.. {
            let entries = LimitedEntries {
                values: saved.values.clone(),
                stop_at: Cell::new(stop_at),
                ..Default::default()
            };
            let want = match save(&entries, ACCOUNT, &large("b")) {
                Ok(()) => large("b"),
                Err(_) => large("a"),
            };
            let finished = entries.writes.get() < stop_at;
            assert_loads(&entries, &want);

            entries.stop_at.set(0);
            clear(&entries, ACCOUNT).unwrap();
            assert!(entries.values.borrow().is_empty(), "stopped at {stop_at}");
            if finished {
                return;
            }
        }
    }

    #[test]
    fn credential_with_a_damaged_part_reads_as_signed_out() {
        let entries = LimitedEntries::default();
        save(&entries, ACCOUNT, &large("a")).unwrap();
        let part = part_account(ACCOUNT, "c", 1);
        entries
            .values
            .borrow_mut()
            .insert(part.clone(), "mixed".to_owned());
        assert!(load(&entries, ACCOUNT).unwrap().is_none());
        entries.values.borrow_mut().remove(&part);
        assert!(load(&entries, ACCOUNT).unwrap().is_none());
    }

    /// Runs `hook` before the `hook_at`-th write, as another process would.
    struct HookedEntries<'a> {
        inner: &'a LimitedEntries,
        hook_at: Cell<usize>,
        hook: &'a dyn Fn(),
    }

    impl HookedEntries<'_> {
        fn before_write(&self) {
            self.hook_at.set(self.hook_at.get().wrapping_sub(1));
            if self.hook_at.get() == 0 {
                (self.hook)();
            }
        }
    }

    impl CredentialEntries for HookedEntries<'_> {
        fn get(&self, account: &str) -> keyring::Result<Option<String>> {
            self.inner.get(account)
        }

        fn set(&self, account: &str, value: &str) -> keyring::Result<()> {
            self.before_write();
            self.inner.set(account, value)
        }

        fn remove(&self, account: &str) -> keyring::Result<()> {
            self.before_write();
            self.inner.remove(account)
        }
    }

    /// The save of v3.203.0, which takes no lock.
    fn save_as_v3203(entries: &impl CredentialEntries, credential: &str) {
        let stored = entries.get(ACCOUNT).unwrap().unwrap_or_default();
        let (slot, replaced) = match parse_manifest(&stored) {
            Some(manifest) if manifest.slot == "a" => ("b", "a"),
            _ => ("a", "b"),
        };
        let manifest = write_parts(entries, ACCOUNT, slot, credential).unwrap();
        entries.set(ACCOUNT, &manifest).unwrap();
        clear_slot(entries, ACCOUNT, replaced).unwrap();
    }

    #[test]
    fn save_is_safe_against_an_earlier_version_saving_at_the_same_time() {
        let store = |entries: &HookedEntries<'_>, earlier: bool, letter: &str| {
            if earlier {
                save_as_v3203(entries, &large(letter));
            } else {
                save(entries, ACCOUNT, &large(letter)).unwrap();
            }
        };
        for (first_is_earlier, paused_is_earlier) in
            [(false, false), (false, true), (true, false), (true, true)]
        {
            for hook_at in 1.. {
                let inner = LimitedEntries::default();
                let plain = HookedEntries {
                    inner: &inner,
                    hook_at: Cell::new(0),
                    hook: &|| {},
                };
                store(&plain, first_is_earlier, "0");
                let paused = HookedEntries {
                    inner: &inner,
                    hook_at: Cell::new(hook_at),
                    hook: &|| store(&plain, !paused_is_earlier, "2"),
                };
                store(&paused, paused_is_earlier, "1");
                let loaded = load(&inner, ACCOUNT).unwrap();
                assert!(
                    loaded == Some(large("1")) || loaded == Some(large("2")),
                    "lost at write {hook_at}: first {first_is_earlier}, paused {paused_is_earlier}"
                );
                let finished = paused.hook_at.get() > 0 && paused.hook_at.get() <= hook_at;
                if finished {
                    break;
                }
            }
        }
    }

    #[test]
    fn reads_go_keyring_macos_wrapped_single_and_split_entries() {
        let small = r#"{"accessToken":"at-go","refreshToken":"rt-go","expiresAt":1766780000}"#;
        let single_b64 = LimitedEntries::default();
        single_b64.values.borrow_mut().insert(
            ACCOUNT.to_owned(),
            format!("go-keyring-base64:{}", STANDARD.encode(small)),
        );
        assert_eq!(load(&single_b64, ACCOUNT).unwrap().as_deref(), Some(small));

        let single_hex = LimitedEntries::default();
        let hex: String = small
            .as_bytes()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        single_hex
            .values
            .borrow_mut()
            .insert(ACCOUNT.to_owned(), format!("go-keyring-encoded:{hex}"));
        assert_eq!(load(&single_hex, ACCOUNT).unwrap().as_deref(), Some(small));

        let payload = format!(
            r#"{{"accessToken":"{}","refreshToken":"rt-go","expiresAt":1766780000}}"#,
            "g".repeat(4000)
        );
        let raw = LimitedEntries::default();
        save(&raw, ACCOUNT, &payload).unwrap();
        let wrapped = LimitedEntries::default();
        for (k, v) in raw.values.borrow().iter() {
            wrapped.values.borrow_mut().insert(
                k.clone(),
                format!("go-keyring-base64:{}", STANDARD.encode(v)),
            );
        }
        assert_eq!(
            load(&wrapped, ACCOUNT).unwrap().as_deref(),
            Some(payload.as_str())
        );
    }

    #[test]
    fn windows_credential_target_matches_contract_and_falls_back_to_legacy() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!(
            "../../../contract-fixtures/native-credential.json"
        ))
        .unwrap();
        let target = &fixture["windowsTarget"];
        assert_eq!(
            windows_credential_target(
                target["service"].as_str().unwrap(),
                target["account"].as_str().unwrap(),
            ),
            target["target"].as_str().unwrap()
        );

        let calls = RefCell::new(Vec::new());
        let got = get_with_legacy_fallback(
            || {
                calls.borrow_mut().push("canonical");
                Ok(None)
            },
            || {
                calls.borrow_mut().push("legacy");
                Ok(Some("legacy-value".to_owned()))
            },
        )
        .unwrap();
        assert_eq!(got.as_deref(), Some("legacy-value"));
        assert_eq!(*calls.borrow(), vec!["canonical", "legacy"]);

        let calls = RefCell::new(Vec::new());
        let got = get_with_legacy_fallback(
            || {
                calls.borrow_mut().push("canonical");
                Ok(Some("canonical-value".to_owned()))
            },
            || {
                calls.borrow_mut().push("legacy");
                Ok(Some("legacy-value".to_owned()))
            },
        )
        .unwrap();
        assert_eq!(got.as_deref(), Some("canonical-value"));
        assert_eq!(*calls.borrow(), vec!["canonical"]);
    }
}
