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
