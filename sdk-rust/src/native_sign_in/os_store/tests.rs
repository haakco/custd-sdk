use std::any::Any;
use std::sync::Mutex;

use keyring_core::api::{Credential, CredentialApi, CredentialStoreApi};

use super::*;

const SERVICE: &str = "custd-sdk";
const ACCOUNT: &str = "client";

type Attributes = HashMap<String, String>;

#[derive(Debug, Clone)]
struct Item {
    attributes: Attributes,
    secret: Vec<u8>,
}

type Items = Arc<Mutex<Vec<Item>>>;

/// A store that finds items as the platform's own store does: a Secret Service item matches when
/// it has every searched attribute, and a Windows or keychain item by its one name.
#[derive(Debug)]
struct FakeStore {
    platform: Platform,
    items: Items,
}

#[derive(Debug)]
struct FakeEntry {
    platform: Platform,
    items: Items,
    search: Attributes,
}

fn attributes(pairs: &[(&str, &str)]) -> Attributes {
    pairs
        .iter()
        .map(|(key, value)| ((*key).to_owned(), (*value).to_owned()))
        .collect()
}

impl CredentialStoreApi for FakeStore {
    fn vendor(&self) -> String {
        "fake".into()
    }

    fn id(&self) -> String {
        "fake".into()
    }

    fn build(
        &self,
        service: &str,
        user: &str,
        modifiers: Option<&HashMap<&str, &str>>,
    ) -> Result<Entry> {
        let target = modifiers.and_then(|modifiers| modifiers.get("target").copied());
        let search = match self.platform {
            Platform::Windows => {
                let name = target.map_or_else(|| format!("{user}.{service}"), str::to_owned);
                attributes(&[("name", &name)])
            }
            Platform::Apple | Platform::SecretService => {
                let mut search = attributes(&[("service", service), ("username", user)]);
                search.extend(target.map(|target| ("target".to_owned(), target.to_owned())));
                search
            }
        };
        Ok(Entry::new_with_credential(Arc::new(FakeEntry {
            platform: self.platform,
            items: self.items.clone(),
            search,
        })))
    }

    fn as_any(&self) -> &dyn Any {
        self
    }
}

impl FakeEntry {
    fn position(&self, items: &[Item]) -> Result<usize> {
        let mut found = items.iter().enumerate().filter(|(_, item)| {
            self.search
                .iter()
                .all(|(key, value)| item.attributes.get(key) == Some(value))
        });
        let (position, _) = found.next().ok_or(Error::NoEntry)?;
        assert!(found.next().is_none(), "ambiguous search {:?}", self.search);
        Ok(position)
    }
}

impl CredentialApi for FakeEntry {
    fn set_secret(&self, secret: &[u8]) -> Result<()> {
        let mut items = self.items.lock().unwrap();
        match self.position(&items) {
            Ok(position) => items[position].secret = secret.to_vec(),
            Err(_) => {
                let mut attributes = self.search.clone();
                if self.platform == Platform::Windows {
                    attributes.insert("username".into(), String::new());
                }
                items.push(Item {
                    attributes,
                    secret: secret.to_vec(),
                });
            }
        }
        Ok(())
    }

    fn get_secret(&self) -> Result<Vec<u8>> {
        let items = self.items.lock().unwrap();
        Ok(items[self.position(&items)?].secret.clone())
    }

    fn get_attributes(&self) -> Result<Attributes> {
        let items = self.items.lock().unwrap();
        Ok(items[self.position(&items)?].attributes.clone())
    }

    fn update_attributes(&self, update: &HashMap<&str, &str>) -> Result<()> {
        let mut items = self.items.lock().unwrap();
        let position = self.position(&items)?;
        for (key, value) in update {
            items[position]
                .attributes
                .insert((*key).to_owned(), (*value).to_owned());
        }
        Ok(())
    }

    fn delete_credential(&self) -> Result<()> {
        let mut items = self.items.lock().unwrap();
        let position = self.position(&items)?;
        items.remove(position);
        Ok(())
    }

    fn get_credential(&self) -> Result<Option<Arc<Credential>>> {
        self.get_secret().map(|_| None)
    }

    fn get_specifiers(&self) -> Option<(String, String)> {
        None
    }

    fn as_any(&self) -> &dyn Any {
        self
    }
}

fn store_with(platform: Platform, saved: &[(&[(&str, &str)], &str)]) -> (FakeStore, Items) {
    let items: Items = Arc::new(Mutex::new(
        saved
            .iter()
            .map(|(pairs, secret)| Item {
                attributes: attributes(pairs),
                secret: secret.as_bytes().to_vec(),
            })
            .collect(),
    ));
    let store = FakeStore {
        platform,
        items: items.clone(),
    };
    (store, items)
}

fn entries(store: &FakeStore) -> OsEntries<'static> {
    OsEntries::find(store, store.platform, SERVICE, ACCOUNT).unwrap()
}

fn saved(items: &Items) -> Vec<(Attributes, String)> {
    items
        .lock()
        .unwrap()
        .iter()
        .map(|item| {
            let secret = String::from_utf8(item.secret.clone()).unwrap();
            (item.attributes.clone(), secret)
        })
        .collect()
}

/// Reads, replaces and removes the one item an earlier release left, which must stay where it is.
fn assert_kept_in_place(platform: Platform, pairs: &[(&str, &str)]) {
    let (store, items) = store_with(platform, &[(pairs, "old")]);
    let entries = entries(&store);
    assert_eq!(entries.get().unwrap().as_deref(), Some("old"));
    entries.set("new").unwrap();
    assert_eq!(saved(&items), [(attributes(pairs), "new".to_owned())]);
    entries.remove().unwrap();
    assert!(saved(&items).is_empty());
    assert_eq!(entries.get().unwrap(), None);
}

const KEYRING_3_ITEM: [(&str, &str); 4] = [
    ("service", SERVICE),
    ("username", ACCOUNT),
    ("target", "default"),
    ("application", "rust-keyring"),
];
const UNTARGETED_ITEM: [(&str, &str); 2] = [("service", SERVICE), ("username", ACCOUNT)];

#[test]
fn secret_service_keeps_an_item_saved_by_keyring_3() {
    assert_kept_in_place(Platform::SecretService, &KEYRING_3_ITEM);
}

#[test]
fn secret_service_keeps_an_item_without_a_target_attribute() {
    assert_kept_in_place(Platform::SecretService, &UNTARGETED_ITEM);
}

#[test]
fn secret_service_reads_its_own_item_first_and_removes_both() {
    let (store, items) = store_with(
        Platform::SecretService,
        &[(&KEYRING_3_ITEM, "own"), (&UNTARGETED_ITEM, "other")],
    );
    // The fake refuses an ambiguous search, as the real store does, so only the canonical
    // entry may be searched while both items exist.
    let entries = entries(&store);
    assert_eq!(entries.get().unwrap().as_deref(), Some("own"));
    entries.remove().unwrap();
    assert!(saved(&items).is_empty());
}

#[test]
fn secret_service_saves_a_new_item_where_keyring_3_looks_for_it() {
    let (store, items) = store_with(Platform::SecretService, &[]);
    entries(&store).set("new").unwrap();
    let want = attributes(&KEYRING_3_ITEM[..3]);
    assert_eq!(saved(&items), [(want, "new".to_owned())]);
}

#[test]
fn keychain_item_is_named_by_service_and_account() {
    assert_kept_in_place(Platform::Apple, &UNTARGETED_ITEM);
}

#[test]
fn windows_reads_the_legacy_name_writes_the_shared_one_and_removes_both() {
    let legacy: &[(&str, &str)] = &[("name", "client.custd-sdk"), ("username", ACCOUNT)];
    let (store, items) = store_with(Platform::Windows, &[(legacy, "old")]);
    let entries = entries(&store);
    assert_eq!(entries.get().unwrap().as_deref(), Some("old"));

    entries.set("new").unwrap();
    assert_eq!(entries.get().unwrap().as_deref(), Some("new"));
    let shared = attributes(&[("name", "custd-sdk:client"), ("username", ACCOUNT)]);
    assert_eq!(
        saved(&items),
        [
            (attributes(legacy), "old".to_owned()),
            (shared, "new".to_owned())
        ]
    );

    entries.remove().unwrap();
    assert!(saved(&items).is_empty());
}

#[test]
fn windows_shared_name_matches_the_contract() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../../contract-fixtures/native-credential.json"
    ))
    .unwrap();
    let field = |name: &str| fixture["windowsTarget"][name].as_str().unwrap().to_owned();
    let (store, items) = store_with(Platform::Windows, &[]);
    let account = field("account");
    OsEntries::find(&store, Platform::Windows, &field("service"), &account)
        .unwrap()
        .set("value")
        .unwrap();
    assert_eq!(saved(&items)[0].0["name"], field("target"));
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
#[test]
fn opens_a_real_os_store() {
    let vendor = open().unwrap().vendor();
    assert!(
        vendor.contains("Keychain") || vendor.contains("Windows"),
        "{vendor}"
    );
}
