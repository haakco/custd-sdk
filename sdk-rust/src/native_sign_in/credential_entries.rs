//! One sign-in credential kept in a credential store whose entries have a size limit.
//!
//! Windows Credential Manager allows 2560 bytes for one entry, which is 1280 characters for the
//! stores that write UTF-16. A token signed with a 4096-bit key is larger, so a large credential
//! is split across numbered part entries.
//!
//! The account's own entry is the commit point. It holds either the credential itself or a
//! manifest naming one of two slots and the checksum of its parts. A save writes the slot the
//! manifest does not name and only then replaces the manifest, so a crash at any moment leaves
//! the old credential or the new one, never a mix.

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use ring::digest::{SHA256, digest};
use serde::{Deserialize, Serialize};

const MAX_ENTRY_LENGTH: usize = 1200;
const SLOTS: [&str; 2] = ["a", "b"];
/// Covers a load that meets another process replacing the credential.
const LOAD_ATTEMPTS: usize = 3;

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
        let Some(stored) = entries.get(account)? else {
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
        let Some(part) = entries.get(&part_account(account, &manifest.slot, index))? else {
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
        let part = part_account(ACCOUNT, "a", 1);
        entries
            .values
            .borrow_mut()
            .insert(part.clone(), "mixed".to_owned());
        assert!(load(&entries, ACCOUNT).unwrap().is_none());
        entries.values.borrow_mut().remove(&part);
        assert!(load(&entries, ACCOUNT).unwrap().is_none());
    }
}
