//! Comprehensive tests for OrgDBRouter<T> matching Go's canonical org_db_router_test.go.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::thread;
use std::time::{Duration, UNIX_EPOCH};

use custd_sdk::{
    ApplicationPrincipal, DEFAULT_ORG_DB_IDLE_TTL, DEFAULT_ORG_DB_REFRESH_INTERVAL,
    ORG_DATABASE_SCHEMA_VERSION, OrgDBError, OrgDBRouter, OrgDBRouterConfig, OrgDatabaseCredential,
    validate_org_database_key,
};

struct TempDir(PathBuf);

impl TempDir {
    fn new(prefix: &str) -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(1);
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!(
            "custd-sdk-org-db-{prefix}-{}-{id}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }

    fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[derive(Debug, Clone)]
struct FakeHandle {
    id: usize,
    key: String,
    version: i32,
    closed: Arc<AtomicBool>,
}

struct HandleTracker {
    next_id: AtomicUsize,
    opened: AtomicUsize,
    closed: AtomicUsize,
}

impl HandleTracker {
    fn new() -> Arc<Self> {
        Arc::new(Self {
            next_id: AtomicUsize::new(1),
            opened: AtomicUsize::new(0),
            closed: AtomicUsize::new(0),
        })
    }

    fn open(&self, cred: &OrgDatabaseCredential) -> Result<FakeHandle, String> {
        let id = self.next_id.fetch_add(1, Ordering::SeqCst);
        self.opened.fetch_add(1, Ordering::SeqCst);
        Ok(FakeHandle {
            id,
            key: cred.key.clone(),
            version: cred.credential_version,
            closed: Arc::new(AtomicBool::new(false)),
        })
    }

    fn close(&self, handle: FakeHandle) {
        handle.closed.store(true, Ordering::SeqCst);
        self.closed.fetch_add(1, Ordering::SeqCst);
    }
}

fn sample_cred(key: &str, version: i32, secret: &str) -> OrgDatabaseCredential {
    OrgDatabaseCredential {
        schema_version: ORG_DATABASE_SCHEMA_VERSION,
        key: key.to_owned(),
        database_uuid: "0198a3b2-0000-7000-8000-000000000001".to_owned(),
        engine: "postgres".to_owned(),
        host: "pg.internal".to_owned(),
        port: 5432,
        database: key.to_owned(),
        user: format!("app_{key}"),
        password: secret.to_owned(),
        url: format!("postgres://app_{key}:{secret}@pg.internal:5432/{key}?sslmode=require"),
        tls_ca_path: Some("/run/hosting/ca.crt".to_owned()),
        credential_version: version,
        desired_generation: i64::from(version),
    }
}

fn write_atomic(path: &Path, data: &[u8]) {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, data).unwrap();
    fs::rename(&tmp, path).unwrap();
}

fn write_cred(dir: &Path, key: &str, cred: &OrgDatabaseCredential) {
    let raw = serde_json::to_vec(cred).unwrap();
    write_atomic(&dir.join(format!("{key}.json")), &raw);
}

fn make_router(cfg: OrgDBRouterConfig, tracker: &Arc<HandleTracker>) -> OrgDBRouter<FakeHandle> {
    let t_open = Arc::clone(tracker);
    let t_close = Arc::clone(tracker);
    OrgDBRouter::new(
        cfg,
        move |cred| t_open.open(cred),
        move |handle| t_close.close(handle),
    )
    .unwrap()
}

#[test]
fn lazy_open_cache_hit_and_cross_org_isolation() {
    let dir = TempDir::new("lazy");
    write_cred(dir.path(), "org_a", &sample_cred("org_a", 1, "pw-a"));
    write_cred(dir.path(), "org_b", &sample_cred("org_b", 1, "pw-b"));

    let mapping = HashMap::from([
        ("uuid-a".to_owned(), "org_a".to_owned()),
        ("uuid-b".to_owned(), "org_b".to_owned()),
        ("uuid-c".to_owned(), "org_missing".to_owned()),
    ]);
    let tracker = HandleTracker::new();
    let router = make_router(
        OrgDBRouterConfig {
            dir: Some(dir.path().to_path_buf()),
            refresh_interval: Duration::ZERO,
            key_for_organisation: Some(Arc::new(move |org_id| {
                mapping
                    .get(org_id)
                    .cloned()
                    .ok_or_else(|| OrgDBError::Unavailable("unknown org".to_owned()))
            })),
            ..OrgDBRouterConfig::default()
        },
        &tracker,
    );

    assert_eq!(tracker.opened.load(Ordering::SeqCst), 0);

    let a1 = router.for_organisation("uuid-a").unwrap();
    let a2 = router.for_organisation("uuid-a").unwrap();
    assert_eq!(a1.id, a2.id);
    assert_eq!(a1.key, "org_a");
    assert_eq!(tracker.opened.load(Ordering::SeqCst), 1);

    let b1 = router.for_organisation("uuid-b").unwrap();
    assert_ne!(a1.id, b1.id);
    assert_eq!(b1.key, "org_b");

    assert!(
        router
            .for_organisation("uuid-c")
            .unwrap_err()
            .is_unavailable()
    );
    // Missing org C does not disrupt org A.
    let a3 = router.for_organisation("uuid-a").unwrap();
    assert_eq!(a3.id, a1.id);

    router.close();
    assert_eq!(
        tracker.opened.load(Ordering::SeqCst),
        tracker.closed.load(Ordering::SeqCst)
    );
}

#[test]
fn rejects_all_invalid_keys_matching_go_grammar() {
    let dir = TempDir::new("keys");
    let tracker = HandleTracker::new();
    let router = make_router(
        OrgDBRouterConfig {
            dir: Some(dir.path().to_path_buf()),
            ..OrgDBRouterConfig::default()
        },
        &tracker,
    );

    let too_long = format!("a{}", "b".repeat(63));
    let invalid = [
        "",
        "   ",
        "../etc",
        "../org_a",
        "_meta",
        "_leading",
        "ORG_A",
        "org-a",
        "org.a",
        "org/a",
        "1org",
        too_long.as_str(),
    ];
    for key in invalid {
        assert!(
            validate_org_database_key(key).is_err(),
            "key {key:?} should be rejected"
        );
        assert!(
            router.for_organisation(key).unwrap_err().is_invalid_key(),
            "router should return InvalidKey for {key:?}"
        );
    }
    assert!(validate_org_database_key(&format!("a{}", "b".repeat(62))).is_ok());
    assert_eq!(tracker.opened.load(Ordering::SeqCst), 0);
}

#[cfg(unix)]
#[test]
fn atomic_kubelet_symlink_swap_and_digest_change_hot_rotate() {
    use std::os::unix::fs::symlink;

    let dir = TempDir::new("symlink");
    let data1 = dir.path().join("..data_1");
    let data2 = dir.path().join("..data_2");
    fs::create_dir_all(&data1).unwrap();
    fs::create_dir_all(&data2).unwrap();
    write_cred(&data1, "org_rot", &sample_cred("org_rot", 1, "pw-v1"));
    write_cred(&data2, "org_rot", &sample_cred("org_rot", 2, "pw-v2"));

    symlink("..data_1", dir.path().join("..data")).unwrap();
    symlink(
        Path::new("..data").join("org_rot.json"),
        dir.path().join("org_rot.json"),
    )
    .unwrap();

    let tracker = HandleTracker::new();
    let router = make_router(
        OrgDBRouterConfig {
            dir: Some(dir.path().to_path_buf()),
            refresh_interval: Duration::ZERO,
            ..OrgDBRouterConfig::default()
        },
        &tracker,
    );

    let h1 = router.for_organisation("org_rot").unwrap();
    assert_eq!(h1.version, 1);

    // Kubelet atomic projection swap: ..data_tmp -> ..data_2 renamed over ..data.
    let tmp_link = dir.path().join("..data_tmp");
    symlink("..data_2", &tmp_link).unwrap();
    fs::rename(&tmp_link, dir.path().join("..data")).unwrap();

    let h2 = router.for_organisation("org_rot").unwrap();
    assert_ne!(h1.id, h2.id);
    assert_eq!(h2.version, 2);
    assert!(h1.closed.load(Ordering::SeqCst));
    assert!(!h2.closed.load(Ordering::SeqCst));

    // Same credentialVersion but changed SHA-256 digest still hot-swaps.
    write_cred(
        &data2,
        "org_rot",
        &sample_cred("org_rot", 2, "pw-v2-changed"),
    );
    let h3 = router.for_organisation("org_rot").unwrap();
    assert_ne!(h2.id, h3.id);
    assert!(h2.closed.load(Ordering::SeqCst));

    router.close();
}

#[test]
fn file_removal_and_corrupt_files_fail_closed_without_secret_leak() {
    const SECRET_PW: &str = "super-secret-password-do-not-leak";
    const SECRET_URL: &str =
        "postgres://app_org_bad:super-secret-password-do-not-leak@pg.internal:5432/org_bad";

    let cred = sample_cred("org_bad", 1, SECRET_PW);
    assert!(!format!("{cred}").contains(SECRET_PW));
    assert!(!format!("{cred}").contains(SECRET_URL));
    assert!(!format!("{cred:?}").contains(SECRET_PW));
    assert!(!format!("{cred:?}").contains(SECRET_URL));

    let dir = TempDir::new("corrupt");
    write_cred(dir.path(), "org_bad", &cred);

    let tracker = HandleTracker::new();
    let router = make_router(
        OrgDBRouterConfig {
            dir: Some(dir.path().to_path_buf()),
            refresh_interval: Duration::ZERO,
            ..OrgDBRouterConfig::default()
        },
        &tracker,
    );

    let h = router.for_organisation("org_bad").unwrap();

    let bad_payloads = [
        format!(r#"{{"schemaVersion":1,"password":"{SECRET_PW}","url":"{SECRET_URL}""#),
        format!(
            r#"{{"schemaVersion":2,"key":"org_bad","password":"{SECRET_PW}","url":"{SECRET_URL}"}}"#
        ),
        format!(
            r#"{{"schemaVersion":1,"key":"other_org","password":"{SECRET_PW}","url":"{SECRET_URL}"}}"#
        ),
        r#"{"schemaVersion":1,"key":"org_bad","url":""}"#.to_owned(),
    ];
    for payload in bad_payloads {
        write_atomic(&dir.path().join("org_bad.json"), payload.as_bytes());
        let err = router.for_organisation("org_bad").unwrap_err();
        assert!(err.is_unavailable(), "{err}");
        let msg = err.to_string();
        assert!(!msg.contains(SECRET_PW), "secret password leaked: {msg}");
        assert!(!msg.contains(SECRET_URL), "secret url leaked: {msg}");
    }
    assert!(h.closed.load(Ordering::SeqCst));

    // Restore then remove file -> evicts and closes immediately.
    write_cred(dir.path(), "org_bad", &cred);
    let h2 = router.for_organisation("org_bad").unwrap();
    fs::remove_file(dir.path().join("org_bad.json")).unwrap();
    assert!(
        router
            .for_organisation("org_bad")
            .unwrap_err()
            .is_unavailable()
    );
    assert!(h2.closed.load(Ordering::SeqCst));
}

#[test]
fn idle_ttl_eviction_refresh_interval_meta_principal_and_close() {
    let dir = TempDir::new("idle");
    write_cred(
        dir.path(),
        "org_stale",
        &sample_cred("org_stale", 1, "pw-1"),
    );
    write_cred(
        dir.path(),
        "org_active",
        &sample_cred("org_active", 1, "pw-1"),
    );
    write_atomic(
        &dir.path().join("_meta.json"),
        br#"{"schemaVersion":1,"desiredGeneration":7,"credentialRevision":3,"keys":["org_stale","org_active"],"digest":"sha256:abc"}"#,
    );

    let default_cfg = OrgDBRouterConfig::default();
    assert_eq!(default_cfg.idle_ttl, DEFAULT_ORG_DB_IDLE_TTL);
    assert_eq!(
        default_cfg.refresh_interval,
        DEFAULT_ORG_DB_REFRESH_INTERVAL
    );

    let now = Arc::new(Mutex::new(UNIX_EPOCH + Duration::from_secs(1_760_000_000)));
    let now_ref = Arc::clone(&now);
    let tracker = HandleTracker::new();
    let router = make_router(
        OrgDBRouterConfig {
            dir: Some(dir.path().to_path_buf()),
            idle_ttl: Duration::from_secs(300),
            refresh_interval: Duration::from_secs(2),
            now: Some(Arc::new(move || *now_ref.lock().unwrap())),
            ..OrgDBRouterConfig::default()
        },
        &tracker,
    );

    let meta = router.meta().unwrap();
    assert_eq!(meta.schema_version, 1);
    assert_eq!(meta.desired_generation, 7);
    assert_eq!(meta.credential_revision, 3);
    assert_eq!(meta.keys, vec!["org_stale", "org_active"]);
    assert_eq!(meta.digest, "sha256:abc");

    let stale = router.for_organisation("org_stale").unwrap();
    let active = router.for_organisation("org_active").unwrap();

    // Within 2s refresh interval (at +1s), returns cached handle without reading disk.
    write_cred(
        dir.path(),
        "org_active",
        &sample_cred("org_active", 2, "pw-2"),
    );
    *now.lock().unwrap() += Duration::from_secs(1);
    let cached = router.for_organisation("org_active").unwrap();
    assert_eq!(cached.id, active.id);

    // At +4m, past refresh_interval -> rotates org_active to v2.
    *now.lock().unwrap() += Duration::from_secs(240);
    let active_v2 = router.for_organisation("org_active").unwrap();
    assert_ne!(active_v2.id, active.id);
    assert_eq!(active_v2.version, 2);

    // Advance 2m: org_stale is 6m01s idle (>5m), org_active is 2m idle (<=5m).
    *now.lock().unwrap() += Duration::from_secs(120);
    let current = *now.lock().unwrap();
    assert_eq!(router.evict_idle(Some(current)), 1);
    assert!(stale.closed.load(Ordering::SeqCst));
    assert!(!active_v2.closed.load(Ordering::SeqCst));

    // for_principal checks.
    assert!(router.for_principal(None).unwrap_err().is_unavailable());
    let empty_org_principal = ApplicationPrincipal {
        subject: "u1".to_owned(),
        environment_id: "e1".to_owned(),
        organisation_id: "   ".to_owned(),
        role: String::new(),
        roles: Vec::new(),
        permissions: Vec::new(),
        acr: String::new(),
        auth_time: None,
        amr: Vec::new(),
        groups: Vec::new(),
        expires_at: current,
    };
    assert!(
        router
            .for_principal(Some(&empty_org_principal))
            .unwrap_err()
            .is_unavailable()
    );
    let valid_principal = ApplicationPrincipal {
        organisation_id: "org_active".to_owned(),
        ..empty_org_principal
    };
    assert_eq!(
        router.for_principal(Some(&valid_principal)).unwrap().id,
        active_v2.id
    );

    // Close closes cached handles, is idempotent, and blocks subsequent lookups.
    router.close();
    router.close();
    assert!(active_v2.closed.load(Ordering::SeqCst));
    assert!(
        router
            .for_organisation("org_active")
            .unwrap_err()
            .is_closed()
    );
}

#[test]
fn per_key_locking_does_not_block_other_orgs_and_handles_concurrent_stress() {
    let dir = TempDir::new("concurrent");
    write_cred(dir.path(), "org_slow", &sample_cred("org_slow", 1, "pw"));
    write_cred(dir.path(), "org_fast", &sample_cred("org_fast", 1, "pw"));

    let (started_tx, started_rx) = mpsc::channel();
    let (release_tx, release_rx) = mpsc::channel();
    let release_rx = Arc::new(Mutex::new(release_rx));
    let slow_opens = Arc::new(AtomicUsize::new(0));
    let tracker = HandleTracker::new();

    let t_open = Arc::clone(&tracker);
    let t_close = Arc::clone(&tracker);
    let slow_opens_ref = Arc::clone(&slow_opens);
    let router = Arc::new(
        OrgDBRouter::new(
            OrgDBRouterConfig {
                dir: Some(dir.path().to_path_buf()),
                refresh_interval: Duration::ZERO,
                ..OrgDBRouterConfig::default()
            },
            move |cred| {
                if cred.key == "org_slow" && slow_opens_ref.fetch_add(1, Ordering::SeqCst) == 0 {
                    let _ = started_tx.send(());
                    let _ = release_rx.lock().unwrap().recv();
                }
                t_open.open(cred)
            },
            move |handle| t_close.close(handle),
        )
        .unwrap(),
    );

    let r1 = Arc::clone(&router);
    let r2 = Arc::clone(&router);
    let t1 = thread::spawn(move || r1.for_organisation("org_slow").unwrap().id);
    let t2 = thread::spawn(move || r2.for_organisation("org_slow").unwrap().id);

    started_rx
        .recv_timeout(Duration::from_secs(2))
        .expect("org_slow open should start");

    // org_fast completes immediately while org_slow is blocked inside open.
    let fast = router.for_organisation("org_fast").unwrap();
    assert_eq!(fast.key, "org_fast");

    release_tx.send(()).unwrap();
    let id1 = t1.join().unwrap();
    let id2 = t2.join().unwrap();
    assert_eq!(id1, id2);
    assert_eq!(slow_opens.load(Ordering::SeqCst), 1);

    router.close();
    assert_eq!(
        tracker.opened.load(Ordering::SeqCst),
        tracker.closed.load(Ordering::SeqCst)
    );
}
