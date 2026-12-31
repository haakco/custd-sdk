//! Complete sign-ins through the public API, against an app and a sign-in service that speak HTTPS on this machine.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::thread;

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use custd_sdk::{Error, MemoryTokenStore, NativeSignIn, NativeSignInOptions, TrustedRoot};
use rcgen::{BasicConstraints, CertificateParams, CertifiedIssuer, IsCa, KeyPair};
use ring::digest;
use rustls::pki_types::PrivateKeyDer;
use rustls::{ServerConfig, ServerConnection, StreamOwned};
use serde_json::{Value, json};
use url::Url;

type Authority = CertifiedIssuer<'static, KeyPair>;

fn authority() -> Authority {
    let mut params = CertificateParams::default();
    params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    CertifiedIssuer::self_signed(params, KeyPair::generate().unwrap()).unwrap()
}

/// One server that is both the app and its sign-in service, as a person's token exchanges reach it.
struct Service {
    origin: String,
    authority: Authority,
    challenge: Arc<Mutex<String>>,
    grants: Arc<Mutex<Vec<String>>>,
}

impl Service {
    fn start() -> Self {
        Self::start_as("localhost")
    }

    /// Starts it with a certificate for `host`, which is always reached as localhost.
    fn start_as(host: &str) -> Self {
        let authority = authority();
        let tls = Arc::new(server_config(&authority, host));
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let origin = format!(
            "https://localhost:{}",
            listener.local_addr().unwrap().port()
        );
        let service = Self {
            origin: origin.clone(),
            authority,
            challenge: Arc::default(),
            grants: Arc::default(),
        };
        let (challenge, grants) = (Arc::clone(&service.challenge), Arc::clone(&service.grants));
        thread::spawn(move || {
            for stream in listener.incoming().map_while(Result::ok) {
                let connection = ServerConnection::new(Arc::clone(&tls)).unwrap();
                // A client that refuses the certificate ends the handshake, so an exchange may fail.
                let _ = answer(
                    StreamOwned::new(connection, stream),
                    &origin,
                    &challenge,
                    &grants,
                );
            }
        });
        service
    }

    fn root(&self) -> TrustedRoot {
        TrustedRoot::from_pem(self.authority.pem().as_bytes()).unwrap()
    }

    fn open(&self, trusted_root: Option<TrustedRoot>) -> custd_sdk::Result<NativeSignIn> {
        NativeSignIn::open_with(
            &self.origin,
            NativeSignInOptions {
                store: Arc::new(MemoryTokenStore::default()),
                trusted_root,
            },
        )
    }

    fn grants(&self) -> Vec<String> {
        self.grants.lock().unwrap().clone()
    }

    /// Does what a person's browser does with the address: sign in, and return to the tool with a code.
    fn approve_in_browser(&self, address: &str) {
        let query: HashMap<String, String> = Url::parse(address)
            .unwrap()
            .query_pairs()
            .into_owned()
            .collect();
        self.challenge
            .lock()
            .unwrap()
            .clone_from(&query["code_challenge"]);
        let callback = Url::parse(&query["redirect_uri"]).unwrap();
        let port = callback.port().unwrap();
        let state = query["state"].clone();
        thread::spawn(move || {
            let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
            write!(
                stream,
                "GET /callback?code=code-1&state={state} HTTP/1.1\r\nHost: localhost:{port}\r\nConnection: close\r\n\r\n"
            )
            .unwrap();
            let _ = stream.read_to_string(&mut String::new());
        });
    }
}

fn server_config(authority: &Authority, host: &str) -> ServerConfig {
    let key = KeyPair::generate().unwrap();
    let certificate = CertificateParams::new(vec![host.to_owned()])
        .unwrap()
        .signed_by(&key, authority)
        .unwrap();
    let key = PrivateKeyDer::try_from(key.serialize_der()).unwrap();
    ServerConfig::builder_with_provider(Arc::new(rustls::crypto::aws_lc_rs::default_provider()))
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_no_client_auth()
        .with_single_cert(vec![certificate.der().clone()], key)
        .unwrap()
}

fn answer(
    stream: StreamOwned<ServerConnection, TcpStream>,
    origin: &str,
    challenge: &Mutex<String>,
    grants: &Mutex<Vec<String>>,
) -> std::io::Result<()> {
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    reader.read_line(&mut line)?;
    let path = line.split(' ').nth(1).unwrap_or_default().to_owned();
    let mut length = 0;
    loop {
        line.clear();
        reader.read_line(&mut line)?;
        if line.trim().is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':')
            && name.eq_ignore_ascii_case("content-length")
        {
            length = value.trim().parse().unwrap();
        }
    }
    let mut body = vec![0; length];
    reader.read_exact(&mut body)?;
    let form: HashMap<String, String> = url::form_urlencoded::parse(&body).into_owned().collect();
    let (status, answer) = match path.as_str() {
        "/.well-known/custd.json" => (200, discovery(origin)),
        "/.well-known/oauth-authorization-server" => (200, metadata(origin)),
        "/oauth2/device/auth" => (200, device_code(origin)),
        "/oauth2/token" => token(
            &form,
            &challenge.lock().unwrap(),
            &mut grants.lock().unwrap(),
        ),
        _ => (404, json!({})),
    };
    let answer = answer.to_string();
    let stream = reader.get_mut();
    write!(
        stream,
        "HTTP/1.1 {status} Answer\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{answer}",
        answer.len()
    )?;
    stream.conn.send_close_notify();
    stream.flush()
}

fn discovery(origin: &str) -> Value {
    json!({
        "apiBaseUrl": "https://api.custd.test", "host": "app.custd.test", "siteUuid": "s-1",
        "browserKey": "site_pk_x", "environment": "prod", "identityMode": "cookieless",
        "nativeSignIn": {
            "issuer": origin, "authorizationEndpoint": format!("{origin}/oauth2/auth"),
            "tokenEndpoint": format!("{origin}/oauth2/token"),
            "endSessionEndpoint": format!("{origin}/oauth2/sessions/logout"),
            "deviceEndpoint": format!("{origin}/oauth2/device/auth"),
            "clientId": "app-native", "audience": "app-native-api",
            "redirectUris": ["http://localhost/callback"],
        },
    })
}

fn metadata(origin: &str) -> Value {
    json!({
        "issuer": origin, "authorization_endpoint": format!("{origin}/oauth2/auth"),
        "token_endpoint": format!("{origin}/oauth2/token"), "jwks_uri": format!("{origin}/jwks.json"),
        "device_authorization_endpoint": format!("{origin}/oauth2/device/auth"),
    })
}

fn device_code(origin: &str) -> Value {
    json!({
        "device_code": "device-1", "user_code": "ABCD1234", "expires_in": 600, "interval": 1,
        "verification_uri": format!("{origin}/device"),
        "verification_uri_complete": format!("{origin}/device?user_code=ABCD1234"),
    })
}

/// Issues a token that is about to expire, so the next use of it is a refresh. A refresh token works once.
fn token(
    form: &HashMap<String, String>,
    challenge: &str,
    grants: &mut Vec<String>,
) -> (u16, Value) {
    let grant = form["grant_type"].clone();
    let good = match grant.as_str() {
        "authorization_code" => {
            let digest = digest::digest(&digest::SHA256, form["code_verifier"].as_bytes());
            form["code"] == "code-1" && URL_SAFE_NO_PAD.encode(digest) == challenge
        }
        "refresh_token" => form["refresh_token"] == format!("refresh-{}", grants.len()),
        _ => form["device_code"] == "device-1",
    };
    if !good {
        return (400, json!({ "error": "invalid_grant" }));
    }
    grants.push(grant);
    let number = grants.len();
    let answer = json!({
        "access_token": format!("access-{number}"), "refresh_token": format!("refresh-{number}"),
        "token_type": "bearer", "expires_in": 5,
    });
    (200, answer)
}

/// Refreshes twice, because the refresh token changes each time, and signs out.
fn refresh_and_sign_out(session: &NativeSignIn) {
    assert_eq!(session.access_token().unwrap(), "access-2");
    assert_eq!(session.access_token().unwrap(), "access-3");
    session.sign_out().unwrap();
    assert!(!session.is_signed_in().unwrap());
    assert!(session.access_token().is_err());
}

#[test]
fn signs_in_with_a_browser_refreshes_and_signs_out() {
    let service = Service::start();
    let session = service.open(Some(service.root())).unwrap();

    let access = session
        .sign_in(|address| service.approve_in_browser(address))
        .unwrap();

    assert_eq!(access, "access-1");
    refresh_and_sign_out(&session);
    assert_eq!(
        service.grants(),
        ["authorization_code", "refresh_token", "refresh_token"]
    );
}

#[test]
fn signs_in_with_a_device_code_refreshes_and_signs_out() {
    let service = Service::start();
    let session = service.open(Some(service.root())).unwrap();
    let mut shown = String::new();

    let access = session
        .sign_in_device(|instructions| shown.clone_from(&instructions.user_code))
        .unwrap();

    assert_eq!((access.as_str(), shown.as_str()), ("access-1", "ABCD1234"));
    refresh_and_sign_out(&session);
    assert_eq!(service.grants().len(), 3);
}

#[test]
fn a_registration_read_earlier_can_trust_the_root_too() {
    let service = Service::start();
    let native = service
        .open(Some(service.root()))
        .unwrap()
        .registration()
        .clone();
    let options = |trusted_root| NativeSignInOptions {
        store: Arc::new(MemoryTokenStore::default()),
        trusted_root,
    };

    let strict = NativeSignIn::from_native_with(native.clone(), options(None));
    assert!(
        strict
            .sign_in_device(|_| panic!("the default trusts no private authority"))
            .is_err()
    );

    let session = NativeSignIn::from_native_with(native, options(Some(service.root())));
    assert_eq!(session.sign_in_device(|_| {}).unwrap(), "access-1");
}

/// Refused while connecting, and not because of an answer that cannot be read.
fn refuses_to_connect(opened: custd_sdk::Result<NativeSignIn>) -> bool {
    matches!(opened, Err(Error::Transport(_)))
}

#[test]
fn checks_every_certificate_as_strictly_as_before() {
    let service = Service::start();
    assert!(service.open(Some(service.root())).is_ok());
    assert!(
        refuses_to_connect(service.open(None)),
        "the default trusts public authorities only"
    );
    let stranger_ca = authority();
    let stranger = TrustedRoot::from_pem(stranger_ca.pem().as_bytes()).unwrap();
    assert!(
        refuses_to_connect(service.open(Some(stranger))),
        "another authority did not sign it"
    );
    let bundle_pem = format!("{}\n{}", stranger_ca.pem(), service.authority.pem());
    let bundle = TrustedRoot::from_pem(bundle_pem.as_bytes()).unwrap();
    assert!(
        service.open(Some(bundle)).is_ok(),
        "a multi-certificate PEM bundle trusts every certificate in it"
    );
    let misnamed = Service::start_as("elsewhere.test");
    assert!(
        refuses_to_connect(misnamed.open(Some(misnamed.root()))),
        "the name must match"
    );
    assert!(matches!(
        TrustedRoot::from_pem(b"not a certificate"),
        Err(Error::InvalidInput(_))
    ));
    assert!(matches!(
        TrustedRoot::from_pem(b"-----BEGIN CERTIFICATE-----\nAQID\n-----END CERTIFICATE-----\n"),
        Err(Error::InvalidInput(_))
    ));
}

#[test]
fn a_trusted_root_does_not_allow_plain_http() {
    let service = Service::start();
    let plain_origin = service.origin.replace("https://", "http://");
    for root in [None, Some(service.root())] {
        let opened = NativeSignIn::open_with(
            &plain_origin,
            NativeSignInOptions {
                store: Arc::new(MemoryTokenStore::default()),
                trusted_root: root,
            },
        );
        assert!(
            matches!(opened, Err(Error::InvalidInput(_))),
            "open_with must refuse plain HTTP origins"
        );
    }
    let mut native = service
        .open(Some(service.root()))
        .unwrap()
        .registration()
        .clone();
    native.issuer = native.issuer.replace("https://", "http://");
    native.token_endpoint = native.token_endpoint.replace("https://", "http://");
    let session = NativeSignIn::from_native_with(
        native,
        NativeSignInOptions {
            store: Arc::new(MemoryTokenStore::default()),
            trusted_root: Some(service.root()),
        },
    );
    assert!(
        session
            .sign_in(|_| panic!("the browser must not open"))
            .is_err()
    );
    assert!(
        session
            .sign_in_device(|_| panic!("no code must be asked for"))
            .is_err()
    );
}
