use std::collections::VecDeque;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use super::*;
use crate::HostedAppDiscovery;
use crate::device::Clock;
use crate::transport::{HttpRequest, HttpResponse, Method, Transport, TransportError};

struct FakeTransport {
    answers: Mutex<VecDeque<std::result::Result<HttpResponse, TransportError>>>,
}

impl FakeTransport {
    fn new(answers: Vec<std::result::Result<HttpResponse, TransportError>>) -> Self {
        Self {
            answers: Mutex::new(answers.into()),
        }
    }
}

impl Transport for FakeTransport {
    fn send(&self, _request: &HttpRequest) -> std::result::Result<HttpResponse, TransportError> {
        self.answers
            .lock()
            .unwrap()
            .pop_front()
            .expect("unexpected request")
    }

    fn stream(
        &self,
        _request: &HttpRequest,
    ) -> std::result::Result<crate::transport::HttpStream, TransportError> {
        unreachable!("sign-in never streams a download")
    }
}

struct FakeClock {
    now: Mutex<Instant>,
}

impl Clock for FakeClock {
    fn now(&self) -> Instant {
        *self.now.lock().unwrap()
    }
    fn sleep(&self, duration: Duration) {
        *self.now.lock().unwrap() += duration;
    }
}

fn json(status: u16, body: &str) -> std::result::Result<HttpResponse, TransportError> {
    Ok(HttpResponse {
        status,
        headers: Vec::new(),
        body: body.as_bytes().to_vec(),
    })
}

fn metadata() -> std::result::Result<HttpResponse, TransportError> {
    json(
        200,
        r#"{"issuer":"https://auth.custd.test","authorization_endpoint":"https://auth.custd.test/oauth2/auth",
        "token_endpoint":"https://auth.custd.test/oauth2/token","jwks_uri":"https://auth.custd.test/.well-known/jwks.json",
        "device_authorization_endpoint":"https://auth.custd.test/oauth2/device/auth"}"#,
    )
}

fn token(access: &str, refresh: &str) -> std::result::Result<HttpResponse, TransportError> {
    json(
        200,
        &format!(
            r#"{{"access_token":"{access}","refresh_token":"{refresh}","token_type":"bearer","expires_in":3600}}"#
        ),
    )
}

fn native() -> HostedNativeSignIn {
    HostedNativeSignIn {
        issuer: "https://auth.custd.test".into(),
        authorization_endpoint: "https://auth.custd.test/oauth2/auth".into(),
        token_endpoint: "https://auth.custd.test/oauth2/token".into(),
        end_session_endpoint: "https://auth.custd.test/oauth2/sessions/logout".into(),
        device_endpoint: "https://auth.custd.test/oauth2/device/auth".into(),
        client_id: "custd-app-env-app-native".into(),
        audience: "app-native".into(),
        redirect_uris: vec![
            "http://localhost/callback".into(),
            "http://127.0.0.1/callback".into(),
            "donewhen://callback".into(),
        ],
        custom_scheme: Some("donewhen".into()),
    }
}

fn now_unix() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn session(store: Arc<MemoryTokenStore>) -> NativeSignIn {
    NativeSignIn::from_native(native(), store)
}

#[test]
fn sign_in_refreshes_the_stored_credential_without_opening_a_browser() {
    let store = Arc::new(MemoryTokenStore::default());
    store
        .save(
            "custd-app-env-app-native",
            &StoredTokens {
                access_token: "stale".into(),
                refresh_token: Some("rt-old".into()),
                expires_at_unix: 0,
            },
        )
        .unwrap();
    let transport = FakeTransport::new(vec![metadata(), token("at-new", "rt-new")]);
    let signed_in = session(store.clone());
    let access = signed_in
        .sign_in_with(&transport, |_| {
            panic!("browser must not open when a refresh works")
        })
        .unwrap();
    assert_eq!(access, "at-new");
    let stored = store.load("custd-app-env-app-native").unwrap().unwrap();
    assert_eq!(stored.refresh_token.as_deref(), Some("rt-new"));
    assert!(stored.expires_at_unix > now_unix());
}

#[test]
fn access_token_serves_fresh_tokens_and_refreshes_expiring_ones() {
    let store = Arc::new(MemoryTokenStore::default());
    store
        .save(
            "custd-app-env-app-native",
            &StoredTokens {
                access_token: "fresh".into(),
                refresh_token: Some("rt-1".into()),
                expires_at_unix: now_unix() + 3600,
            },
        )
        .unwrap();
    let signed_in = session(store.clone());
    assert_eq!(
        signed_in
            .access_token_with(&FakeTransport::new(vec![]))
            .unwrap(),
        "fresh"
    );

    store
        .save(
            "custd-app-env-app-native",
            &StoredTokens {
                access_token: "expiring".into(),
                refresh_token: Some("rt-1".into()),
                expires_at_unix: now_unix() + 10,
            },
        )
        .unwrap();
    let transport = FakeTransport::new(vec![metadata(), token("at-2", "rt-2")]);
    assert_eq!(signed_in.access_token_with(&transport).unwrap(), "at-2");
    let stored = store.load("custd-app-env-app-native").unwrap().unwrap();
    assert_eq!(stored.access_token, "at-2");
    assert_eq!(stored.refresh_token.as_deref(), Some("rt-2"));
}

#[test]
fn sign_out_clears_the_credential_and_access_token_then_refuses() {
    let store = Arc::new(MemoryTokenStore::default());
    store
        .save(
            "custd-app-env-app-native",
            &StoredTokens {
                access_token: "fresh".into(),
                refresh_token: Some("rt-1".into()),
                expires_at_unix: now_unix() + 3600,
            },
        )
        .unwrap();
    let signed_in = session(store);
    assert!(signed_in.is_signed_in().unwrap());
    signed_in.sign_out().unwrap();
    assert!(!signed_in.is_signed_in().unwrap());
    assert!(
        signed_in
            .access_token_with(&FakeTransport::new(vec![]))
            .is_err()
    );
}

#[test]
fn device_sign_in_stores_the_issued_token() {
    let store = Arc::new(MemoryTokenStore::default());
    let transport = FakeTransport::new(vec![
        metadata(),
        json(
            200,
            r#"{"device_code":"dc-1","user_code":"ABCD1234","verification_uri":"https://auth.custd.test/device","expires_in":600,"interval":0}"#,
        ),
        token("at-device", "rt-device"),
    ]);
    let clock = FakeClock {
        now: Mutex::new(Instant::now()),
    };
    let signed_in = session(store.clone());
    let shown = Mutex::new(String::new());
    let access = signed_in
        .sign_in_device_with(&transport, &clock, |instructions| {
            *shown.lock().unwrap() = instructions.user_code.clone();
        })
        .unwrap();
    assert_eq!(access, "at-device");
    assert_eq!(shown.into_inner().unwrap(), "ABCD1234");
    assert!(signed_in.is_signed_in().unwrap());
}

#[test]
fn discovery_parses_the_native_sign_in_block() {
    let discovery: HostedAppDiscovery = serde_json::from_str(
        r#"{"apiBaseUrl":"https://api.custd.test","host":"app.apps.custd.test","siteUuid":"s-1",
        "browserKey":"site_pk_x","environment":"prod","identityMode":"signed_in","signIn":null,
        "nativeSignIn":{"issuer":"https://auth.custd.test","authorizationEndpoint":"https://auth.custd.test/oauth2/auth",
        "tokenEndpoint":"https://auth.custd.test/oauth2/token","endSessionEndpoint":"https://auth.custd.test/oauth2/sessions/logout",
        "deviceEndpoint":"https://auth.custd.test/oauth2/device/auth","clientId":"custd-app-env-app-native",
        "audience":"app-native","redirectUris":["http://localhost/callback","donewhen://callback"],"customScheme":"donewhen"}}"#,
    )
    .unwrap();
    let native = discovery.native_sign_in.expect("native block");
    assert_eq!(native.client_id, "custd-app-env-app-native");
    assert_eq!(native.audience, "app-native");
    assert_eq!(native.custom_scheme.as_deref(), Some("donewhen"));
    assert_eq!(native.redirect_uris.len(), 2);
    let _ = Method::Get;
}

struct HookTransport<F> {
    handler: F,
}

impl<F> Transport for HookTransport<F>
where
    F: Fn(&HttpRequest) -> std::result::Result<HttpResponse, TransportError> + Send + Sync,
{
    fn send(&self, request: &HttpRequest) -> std::result::Result<HttpResponse, TransportError> {
        (self.handler)(request)
    }

    fn stream(
        &self,
        _request: &HttpRequest,
    ) -> std::result::Result<crate::transport::HttpStream, TransportError> {
        unreachable!("sign-in never streams a download")
    }
}

#[test]
fn access_token_preserves_stored_tokens_on_network_error_and_503() {
    let cases: Vec<(&str, std::result::Result<HttpResponse, TransportError>)> = vec![
        (
            "pre-send network error",
            Err(TransportError::PreSend("connection refused".into())),
        ),
        (
            "post-send timeout",
            Err(TransportError::Failed("read timed out".into())),
        ),
        (
            "http 503",
            json(503, r#"{"error":"temporarily_unavailable"}"#),
        ),
        (
            "http 503 with invalid_grant body",
            json(503, r#"{"error":"invalid_grant"}"#),
        ),
    ];

    for (label, response) in cases {
        let store = Arc::new(MemoryTokenStore::default());
        store
            .save(
                "custd-app-env-app-native",
                &StoredTokens {
                    access_token: "expiring".into(),
                    refresh_token: Some("rt-1".into()),
                    expires_at_unix: now_unix().saturating_sub(5),
                },
            )
            .unwrap();
        let signed_in = session(store.clone());

        let transport = FakeTransport::new(vec![metadata(), response.clone()]);
        assert!(
            signed_in.access_token_with(&transport).is_err(),
            "{label}: access_token_with should fail"
        );
        let stored = store
            .load("custd-app-env-app-native")
            .unwrap()
            .unwrap_or_else(|| panic!("{label}: stored tokens must not be cleared"));
        assert_eq!(stored.access_token, "expiring");
        assert_eq!(stored.refresh_token.as_deref(), Some("rt-1"));

        let sign_in_transport = FakeTransport::new(vec![metadata(), response]);
        assert!(
            signed_in
                .sign_in_with(&sign_in_transport, |_| {
                    panic!("{label}: browser must not open on transient refresh error")
                })
                .is_err(),
            "{label}: sign_in_with should return transient error"
        );
        let stored_after_sign_in = store
            .load("custd-app-env-app-native")
            .unwrap()
            .unwrap_or_else(|| panic!("{label}: sign_in_with must not clear stored tokens"));
        assert_eq!(stored_after_sign_in.refresh_token.as_deref(), Some("rt-1"));
    }
}

#[test]
fn access_token_clears_stored_tokens_on_invalid_grant_when_refresh_token_matches() {
    let store = Arc::new(MemoryTokenStore::default());
    store
        .save(
            "custd-app-env-app-native",
            &StoredTokens {
                access_token: "expiring".into(),
                refresh_token: Some("rt-1".into()),
                expires_at_unix: now_unix().saturating_sub(5),
            },
        )
        .unwrap();
    let signed_in = session(store.clone());
    let transport = FakeTransport::new(vec![metadata(), json(400, r#"{"error":"invalid_grant"}"#)]);

    assert!(signed_in.access_token_with(&transport).is_err());
    assert!(store.load("custd-app-env-app-native").unwrap().is_none());
}

#[test]
fn access_token_returns_reloaded_token_on_invalid_grant_when_concurrently_rotated() {
    let store = Arc::new(MemoryTokenStore::default());
    store
        .save(
            "custd-app-env-app-native",
            &StoredTokens {
                access_token: "expiring".into(),
                refresh_token: Some("rt-1".into()),
                expires_at_unix: now_unix().saturating_sub(5),
            },
        )
        .unwrap();
    let signed_in = session(store.clone());

    let peer_store = store.clone();
    let transport = HookTransport {
        handler: move |req: &HttpRequest| {
            if req.url.ends_with("/.well-known/oauth-authorization-server") {
                return metadata();
            }
            peer_store
                .save(
                    "custd-app-env-app-native",
                    &StoredTokens {
                        access_token: "at-from-peer".into(),
                        refresh_token: Some("rt-2".into()),
                        expires_at_unix: now_unix() + 3600,
                    },
                )
                .unwrap();
            json(400, r#"{"error":"invalid_grant"}"#)
        },
    };

    let access = signed_in.access_token_with(&transport).unwrap();
    assert_eq!(access, "at-from-peer");
    let stored = store
        .load("custd-app-env-app-native")
        .unwrap()
        .expect("rotated tokens must remain stored");
    assert_eq!(stored.access_token, "at-from-peer");
    assert_eq!(stored.refresh_token.as_deref(), Some("rt-2"));
}

#[test]
fn access_token_returns_reloaded_token_on_invalid_grant_when_valid_beyond_expiry_margin() {
    let store = Arc::new(MemoryTokenStore::default());
    store
        .save(
            "custd-app-env-app-native",
            &StoredTokens {
                access_token: "expiring".into(),
                refresh_token: Some("rt-1".into()),
                expires_at_unix: now_unix().saturating_sub(5),
            },
        )
        .unwrap();
    let signed_in = session(store.clone());

    let peer_store = store.clone();
    let transport = HookTransport {
        handler: move |req: &HttpRequest| {
            if req.url.ends_with("/.well-known/oauth-authorization-server") {
                return metadata();
            }
            peer_store
                .save(
                    "custd-app-env-app-native",
                    &StoredTokens {
                        access_token: "at-fresh-same-rt".into(),
                        refresh_token: Some("rt-1".into()),
                        expires_at_unix: now_unix() + 3600,
                    },
                )
                .unwrap();
            json(400, r#"{"error":"invalid_grant"}"#)
        },
    };

    let access = signed_in.access_token_with(&transport).unwrap();
    assert_eq!(access, "at-fresh-same-rt");
    let stored = store
        .load("custd-app-env-app-native")
        .unwrap()
        .expect("fresh tokens must remain stored");
    assert_eq!(stored.access_token, "at-fresh-same-rt");
}

#[test]
fn sign_in_returns_reloaded_token_on_invalid_grant_when_concurrently_rotated() {
    let store = Arc::new(MemoryTokenStore::default());
    store
        .save(
            "custd-app-env-app-native",
            &StoredTokens {
                access_token: "expiring".into(),
                refresh_token: Some("rt-1".into()),
                expires_at_unix: now_unix().saturating_sub(5),
            },
        )
        .unwrap();
    let signed_in = session(store.clone());

    let peer_store = store.clone();
    let transport = HookTransport {
        handler: move |req: &HttpRequest| {
            if req.url.ends_with("/.well-known/oauth-authorization-server") {
                return metadata();
            }
            peer_store
                .save(
                    "custd-app-env-app-native",
                    &StoredTokens {
                        access_token: "at-from-peer".into(),
                        refresh_token: Some("rt-2".into()),
                        expires_at_unix: now_unix() + 3600,
                    },
                )
                .unwrap();
            json(400, r#"{"error":"invalid_grant"}"#)
        },
    };

    let access = signed_in
        .sign_in_with(&transport, |_| {
            panic!("browser must not open when a peer already rotated the token")
        })
        .unwrap();
    assert_eq!(access, "at-from-peer");
    let stored = store
        .load("custd-app-env-app-native")
        .unwrap()
        .expect("rotated tokens must remain stored");
    assert_eq!(stored.refresh_token.as_deref(), Some("rt-2"));
}

#[test]
fn sign_in_clears_revoked_unexpired_credential_on_invalid_grant() {
    let store = Arc::new(MemoryTokenStore::default());
    // Access token is still unexpired, but the refresh token has been revoked.
    store
        .save(
            "custd-app-env-app-native",
            &StoredTokens {
                access_token: "at-revoked-unexpired".into(),
                refresh_token: Some("rt-revoked".into()),
                expires_at_unix: now_unix() + 3600,
            },
        )
        .unwrap();
    let signed_in = session(store.clone());
    let transport = FakeTransport::new(vec![metadata(), json(400, r#"{"error":"invalid_grant"}"#)]);

    let outcome = signed_in.try_refresh_for_sign_in(&transport).unwrap();
    assert!(
        outcome.is_none(),
        "sign_in must not return the revoked credential; got {outcome:?}"
    );
    assert!(
        store.load("custd-app-env-app-native").unwrap().is_none(),
        "revoked credential must be cleared before opening the browser"
    );
}

struct ProbeTrackingStore {
    inner: Arc<MemoryTokenStore>,
    saves: Mutex<Vec<String>>,
    clears: Mutex<Vec<String>>,
    on_probe_save: Box<dyn Fn(&MemoryTokenStore) + Send + Sync>,
}

impl TokenStore for ProbeTrackingStore {
    fn load(&self, account: &str) -> Result<Option<StoredTokens>> {
        self.inner.load(account)
    }

    fn save(&self, account: &str, tokens: &StoredTokens) -> Result<()> {
        self.saves.lock().unwrap().push(account.to_owned());
        self.inner.save(account, tokens)?;
        if tokens.access_token.starts_with("probe") {
            // A token signed with a 4096-bit key is over 3000 characters.
            assert!(tokens.access_token.len() >= 4096, "probe is too small");
            (self.on_probe_save)(&self.inner);
        }
        Ok(())
    }

    fn clear(&self, account: &str) -> Result<()> {
        self.clears.lock().unwrap().push(account.to_owned());
        self.inner.clear(account)
    }
}

#[test]
fn probe_store_uses_dedicated_probe_account_and_preserves_concurrent_login() {
    let inner = Arc::new(MemoryTokenStore::default());
    let tracker = Arc::new(ProbeTrackingStore {
        inner: inner.clone(),
        saves: Mutex::new(Vec::new()),
        clears: Mutex::new(Vec::new()),
        on_probe_save: Box::new(|mem| {
            mem.save(
                "custd-app-env-app-native",
                &StoredTokens {
                    access_token: "at-concurrent-login".into(),
                    refresh_token: Some("rt-concurrent".into()),
                    expires_at_unix: now_unix() + 3600,
                },
            )
            .unwrap();
        }),
    });
    let signed_in = NativeSignIn::from_native(native(), tracker.clone());

    signed_in.probe_store().unwrap();

    let real = inner
        .load("custd-app-env-app-native")
        .unwrap()
        .expect("concurrent login on the real account must survive probe_store");
    assert_eq!(real.access_token, "at-concurrent-login");
    assert_eq!(real.refresh_token.as_deref(), Some("rt-concurrent"));
    assert!(
        !tracker
            .saves
            .lock()
            .unwrap()
            .iter()
            .any(|acct| acct == "custd-app-env-app-native"),
        "probe_store must never save to the real credential account"
    );
    assert!(
        !tracker
            .clears
            .lock()
            .unwrap()
            .iter()
            .any(|acct| acct == "custd-app-env-app-native"),
        "probe_store must never clear the real credential account"
    );
    assert!(
        inner
            .load("custd-app-env-app-native-probe")
            .unwrap()
            .is_none(),
        "probe_store must clean up its probe entry"
    );
}

#[test]
fn keyring_uses_a_real_os_backend() {
    let entry = keyring::Entry::new("custd-sdk-test", "backend-check").unwrap();
    assert!(
        entry
            .get_credential()
            .downcast_ref::<keyring::mock::MockCredential>()
            .is_none(),
        "keyring must have a real OS backend enabled rather than the in-memory mock store"
    );
}

#[test]
#[ignore = "needs an unlocked operating system credential store; run with --ignored"]
fn keyring_store_persists_a_large_credential() {
    let service = format!("custd-sdk-test-{}", std::process::id());
    let account = "persistence-check";
    let tokens = StoredTokens {
        access_token: "t".repeat(4096),
        refresh_token: Some("rt-keyring-roundtrip".into()),
        expires_at_unix: now_unix() + 3600,
    };
    KeyringTokenStore::with_service(service.clone())
        .save(account, &tokens)
        .expect("this machine has no unlocked credential store");

    let store = KeyringTokenStore::with_service(service);
    let loaded = store.load(account).unwrap().expect("saved credential");
    assert_eq!(loaded.access_token, tokens.access_token);
    assert_eq!(loaded.refresh_token, tokens.refresh_token);
    store.clear(account).unwrap();
    assert!(store.load(account).unwrap().is_none());
}

const ACCOUNT: &str = "custd-app-env-app-native";

fn expiring_store() -> Arc<MemoryTokenStore> {
    let store = Arc::new(MemoryTokenStore::default());
    store
        .save(ACCOUNT, &login("at-old", "rt-1", now_unix()))
        .unwrap();
    store
}

fn login(access: &str, refresh: &str, expires_at_unix: u64) -> StoredTokens {
    StoredTokens {
        access_token: access.into(),
        refresh_token: Some(refresh.into()),
        expires_at_unix,
    }
}

/// Answers a refresh with `at-new` after running `on_refresh` while it is in flight.
fn refreshing(on_refresh: impl Fn() + Send + Sync) -> impl Transport {
    HookTransport {
        handler: move |req: &HttpRequest| {
            if req.url.ends_with("/.well-known/oauth-authorization-server") {
                return metadata();
            }
            on_refresh();
            token("at-new", "rt-2")
        },
    }
}

#[test]
fn sign_out_during_a_refresh_stays_signed_out() {
    let store = expiring_store();
    let (started_tx, started_rx) = std::sync::mpsc::channel();
    let transport = refreshing(move || {
        started_tx.send(()).unwrap();
        std::thread::sleep(Duration::from_millis(100));
    });
    std::thread::scope(|scope| {
        let refresh = store.clone();
        scope.spawn(move || session(refresh).access_token_with(&transport));
        started_rx.recv().unwrap();
        // The app builds a new session for each call.
        session(store.clone()).sign_out().unwrap();
    });
    assert!(store.load(ACCOUNT).unwrap().is_none());
}

#[test]
fn refresh_keeps_what_another_writer_stored_meanwhile() {
    // A version without the shared lock writes while this refresh is running.
    let store = expiring_store();
    let transport = refreshing(|| {
        store
            .save(ACCOUNT, &login("at-other", "rt-other", now_unix() + 3600))
            .unwrap();
    });
    let access = session(store.clone())
        .access_token_with(&transport)
        .unwrap();
    assert_eq!(access, "at-other");
    let stored = store.load(ACCOUNT).unwrap().unwrap();
    assert_eq!(stored.refresh_token.as_deref(), Some("rt-other"));

    let store = expiring_store();
    let transport = refreshing(|| store.clear(ACCOUNT).unwrap());
    let signed_out = session(store.clone()).access_token_with(&transport);
    assert!(
        signed_out
            .unwrap_err()
            .to_string()
            .contains("not signed in")
    );
    assert!(store.load(ACCOUNT).unwrap().is_none());
}

#[test]
fn sessions_sharing_a_login_refresh_it_once() {
    let store = expiring_store();
    let refreshes = std::sync::atomic::AtomicUsize::new(0);
    let transport = refreshing(|| {
        refreshes.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        std::thread::sleep(Duration::from_millis(20));
    });
    std::thread::scope(|scope| {
        for _ in 0..8 {
            scope.spawn(|| {
                let access = session(store.clone()).access_token_with(&transport);
                assert_eq!(access.unwrap(), "at-new");
            });
        }
    });
    assert_eq!(refreshes.load(std::sync::atomic::Ordering::SeqCst), 1);
}

#[test]
fn device_sign_in_uses_the_published_endpoint() {
    let requested = Mutex::new(Vec::new());
    let transport = HookTransport {
        handler: |req: &HttpRequest| {
            requested.lock().unwrap().push(req.url.clone());
            if req.url.ends_with("/published/device") {
                return json(
                    200,
                    r#"{"device_code":"dc-1","user_code":"ABCD1234","verification_uri":"https://auth.custd.test/device","expires_in":600}"#,
                );
            }
            if req.url.ends_with("/oauth2/token") {
                return token("at-device", "rt-device");
            }
            json(
                200,
                r#"{"issuer":"https://auth.custd.test","authorization_endpoint":"https://auth.custd.test/oauth2/auth",
                "token_endpoint":"https://auth.custd.test/oauth2/token","jwks_uri":"https://auth.custd.test/.well-known/jwks.json"}"#,
            )
        },
    };
    let mut native = native();
    native.device_endpoint = "https://auth.custd.test/published/device".into();
    let clock = FakeClock {
        now: Mutex::new(Instant::now()),
    };
    let access = NativeSignIn::from_native(native, Arc::new(MemoryTokenStore::default()))
        .sign_in_device_with(&transport, &clock, |_| {})
        .unwrap();
    assert_eq!(access, "at-device", "{:?}", requested.lock().unwrap());
}

#[test]
fn debug_output_never_shows_a_token() {
    let store = expiring_store();
    let stored = store.load(ACCOUNT).unwrap().unwrap();
    let grant = crate::AppRealtimeGrant {
        token: "grant-secret".into(),
        expires_at: "2099-01-01T00:00:00Z".into(),
    };
    let shown = format!("{store:?} {stored:?} {grant:?}");
    for secret in ["at-old", "rt-1", "grant-secret"] {
        assert!(!shown.contains(secret), "{shown}");
    }
    assert!(shown.contains("2099-01-01"), "{shown}");
}

#[test]
fn stored_credential_format_is_shared_by_every_sdk() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../contract-fixtures/native-credential.json"
    ))
    .unwrap();
    for (group, refresh) in [("readable", Some("rt-1")), ("readableWithoutRefresh", None)] {
        for (name, encoded) in fixture[group].as_object().unwrap() {
            let tokens = decode_credential(encoded.as_str().unwrap())
                .unwrap_or_else(|| panic!("{group} {name} is unreadable"));
            assert_eq!(tokens.access_token, "at-1", "{name}");
            assert_eq!(tokens.refresh_token.as_deref(), refresh, "{name}");
            assert_eq!(tokens.expires_at_unix, 1_766_780_000, "{name}");
            let json = |text: &str| serde_json::from_str::<serde_json::Value>(text).unwrap();
            assert_eq!(
                json(&encode_credential(&tokens).unwrap()),
                json(fixture[group]["shared"].as_str().unwrap()),
                "{name}"
            );
        }
    }
    for encoded in fixture["unreadable"].as_array().unwrap() {
        let encoded = encoded.as_str().unwrap();
        assert!(decode_credential(encoded).is_none(), "{encoded}");
    }
    for corrupt in [
        r#"{"accessToken":"at-1","expiresAt":-1}"#,
        r#"{"accessToken":"at-1","expiresAt":1e25}"#,
        r#"{"accessToken":"at-1","expiresAt":1e30}"#,
        r#"{"accessToken":"at-1","expiresAtMs":-5000}"#,
        r#"{"accessToken":"at-1","expiresAtMs":1e30}"#,
    ] {
        assert!(
            decode_credential(corrupt).is_none(),
            "corrupt expiry must be rejected: {corrupt}"
        );
    }
}
