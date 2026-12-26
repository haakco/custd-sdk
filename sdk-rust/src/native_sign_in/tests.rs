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
        if tokens.access_token == "probe" {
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
fn keyring_uses_real_os_backend_and_persists_across_separate_entries() {
    let service = format!("custd-sdk-test-{}", std::process::id());
    let account = "backend-persistence-check";
    let entry1 = keyring::Entry::new(&service, account).expect("construct keyring entry");
    assert!(
        entry1
            .get_credential()
            .downcast_ref::<keyring::mock::MockCredential>()
            .is_none(),
        "keyring must have a real OS backend enabled rather than the in-memory mock store"
    );

    // When an OS keyring daemon/service is running, saving via one Entry instance must be
    // readable through a second independent Entry instance (the mock store fails this because
    // each Entry holds its own isolated memory). In headless Linux CI with no Secret Service
    // daemon, saving fails closed with an error rather than silently losing the credential.
    let store = KeyringTokenStore::with_service(service);
    let tokens = StoredTokens {
        access_token: "at-keyring-roundtrip".into(),
        refresh_token: Some("rt-keyring-roundtrip".into()),
        expires_at_unix: now_unix() + 3600,
    };
    match store.save(account, &tokens) {
        Ok(()) => {
            let loaded = store
                .load(account)
                .expect("load from second Entry instance")
                .expect("credential saved through first Entry must be visible to second Entry");
            assert_eq!(loaded.access_token, tokens.access_token);
            assert_eq!(loaded.refresh_token, tokens.refresh_token);
            store.clear(account).expect("clean up test keyring entry");
        }
        Err(_) => {
            // Headless environment without an unlocked OS credential store: fail closed.
            assert!(
                store.load(account).is_err() || store.load(account).unwrap().is_none(),
                "unavailable OS store must not fabricate stored credentials"
            );
        }
    }
}
