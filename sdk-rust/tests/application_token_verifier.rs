//! Comprehensive tests for offline ApplicationTokenVerifier matching Go's canonical behavior.

mod support;

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use custd_sdk::testing::{FakeCustd, FakeCustdConfig, FakeTokenOptions};
use custd_sdk::{ApplicationTokenError, ApplicationTokenVerifier, ApplicationTokenVerifierConfig};
use serde_json::json;
use support::{FakeServer, answer};

const TEST_ENV: &str = "01a104c3-fd1a-7f1e-8cf4-442b200c62dc";
const OTHER_ENV: &str = "01a104c3-fd1a-7f2e-9c54-5d3b4a1c9f10";
const TEST_AUD: &str = "meridian-api";
const TEST_SUBJECT: &str = "0190f1a2-0000-7000-8000-000000000001";
const TEST_ORG: &str = "0190f1a2-0000-7000-8000-0000000000bb";

fn fake_for(issuer: &str) -> FakeCustd {
    FakeCustd::with_config(FakeCustdConfig {
        issuer: issuer.to_owned(),
        environment_id: TEST_ENV.to_owned(),
        application_audience: TEST_AUD.to_owned(),
        ..FakeCustdConfig::default()
    })
}

fn valid_opts() -> FakeTokenOptions {
    FakeTokenOptions {
        subject: TEST_SUBJECT.to_owned(),
        organisation_id: TEST_ORG.to_owned(),
        role: "clinician".to_owned(),
        ..FakeTokenOptions::default()
    }
}

#[test]
fn verifies_valid_token_and_extracts_principal_permissions_and_helpers() {
    let fake = FakeCustd::with_config(FakeCustdConfig {
        issuer: "https://login.custd.test/".to_owned(),
        environment_id: TEST_ENV.to_owned(),
        application_audience: TEST_AUD.to_owned(),
        ..FakeCustdConfig::default()
    });
    let verifier = fake.verifier();

    let auth_at = UNIX_EPOCH + Duration::from_secs(1_760_000_000);
    let token = fake.mint_token(&FakeTokenOptions {
        subject: TEST_SUBJECT.to_owned(),
        organisation_id: TEST_ORG.to_owned(),
        role: "clinician".to_owned(),
        roles: vec!["clinician".to_owned(), "supervisor".to_owned()],
        permissions: vec!["records:read".to_owned(), "records:write".to_owned()],
        acr: Some("aal2".to_owned()),
        amr: vec!["pwd".to_owned(), "totp".to_owned()],
        auth_time: Some(auth_at),
        ..FakeTokenOptions::default()
    });

    let principal = verifier.verify(&token).expect("valid token must verify");
    assert_eq!(principal.subject, TEST_SUBJECT);
    assert_eq!(principal.environment_id, TEST_ENV);
    assert_eq!(principal.organisation_id, TEST_ORG);
    assert_eq!(principal.role, "clinician");
    assert_eq!(principal.roles, vec!["clinician", "supervisor"]);
    assert_eq!(principal.permissions, vec!["records:read", "records:write"]);
    assert_eq!(principal.acr, "aal2");
    assert_eq!(principal.amr, vec!["pwd", "totp"]);
    assert_eq!(principal.auth_time, Some(auth_at));
    assert_eq!(principal.groups.len(), 1);

    assert!(principal.has_permission("records:read"));
    assert!(!principal.has_permission("records:delete"));
    assert!(!principal.has_permission(""));
    assert!(principal.has_any_permission(&["records:delete", "records:write"]));
    assert!(!principal.has_any_permission(&["records:delete"]));
    assert!(!principal.has_any_permission(&[]));
    assert!(principal.has_all_permissions(&["records:read", "records:write"]));
    assert!(!principal.has_all_permissions(&["records:read", "records:delete"]));
    assert!(principal.has_all_permissions(&[]));
}

#[test]
fn refuses_environment_audience_issuer_expiry_nbf_signature_and_incomplete_tokens() {
    let fake = FakeCustd::with_config(FakeCustdConfig {
        issuer: "https://login.custd.test".to_owned(),
        environment_id: TEST_ENV.to_owned(),
        application_audience: TEST_AUD.to_owned(),
        ..FakeCustdConfig::default()
    });
    let now = Arc::new(Mutex::new(SystemTime::now()));
    let now_ref = Arc::clone(&now);
    let verifier = fake.verifier().with_clock(move || *now_ref.lock().unwrap());

    // Valid token with uppercase environment_id (case-insensitive match) and trailing slash issuer.
    let valid_token = fake.mint_token(&FakeTokenOptions {
        issuer: Some("https://login.custd.test/".to_owned()),
        environment_id: Some(TEST_ENV.to_uppercase()),
        ..valid_opts()
    });
    assert!(verifier.verify(&valid_token).is_ok());

    // 1. Environment mismatch
    let wrong_env = fake.mint_token(&FakeTokenOptions {
        environment_id: Some(OTHER_ENV.to_owned()),
        ..valid_opts()
    });
    let err = verifier.verify(&wrong_env).unwrap_err();
    assert!(err.is_refused());
    assert!(err.to_string().ends_with("environment mismatch"), "{err}");
    assert!(!err.to_string().contains(&wrong_env));

    // 2. Audience mismatch
    let wrong_aud = fake.mint_token(&FakeTokenOptions {
        audience: Some("other-app".to_owned()),
        ..valid_opts()
    });
    let err = verifier.verify(&wrong_aud).unwrap_err();
    assert!(err.is_refused());
    assert!(err.to_string().ends_with("audience mismatch"), "{err}");

    // 3. Issuer mismatch
    let wrong_iss = fake.mint_token(&FakeTokenOptions {
        issuer: Some("https://evil.example".to_owned()),
        ..valid_opts()
    });
    let err = verifier.verify(&wrong_iss).unwrap_err();
    assert!(err.is_refused());
    assert!(err.to_string().ends_with("issuer mismatch"), "{err}");

    // 4. Expired beyond 30s leeway
    let short_lived = fake.mint_token(&FakeTokenOptions {
        expires_in: Duration::from_secs(60),
        ..valid_opts()
    });
    // At +89s (within 30s leeway of 60s exp) -> still valid.
    *now.lock().unwrap() = SystemTime::now() + Duration::from_secs(85);
    assert!(verifier.verify(&short_lived).is_ok());
    // At +95s (past 30s leeway) -> refused as expired.
    *now.lock().unwrap() = SystemTime::now() + Duration::from_secs(95);
    let err = verifier.verify(&short_lived).unwrap_err();
    assert!(err.is_refused());
    assert!(err.to_string().ends_with("token expired"), "{err}");
    *now.lock().unwrap() = SystemTime::now();

    // 5. Not yet valid (nbf > now + leeway)
    let future_nbf = fake.mint_token(&FakeTokenOptions {
        not_before: Some(SystemTime::now() + Duration::from_secs(120)),
        expires_in: Duration::from_secs(600),
        ..valid_opts()
    });
    let err = verifier.verify(&future_nbf).unwrap_err();
    assert!(err.is_refused());
    assert!(err.to_string().ends_with("token not yet valid"), "{err}");

    // 6. Tampered signature
    let tampered = format!("{valid_token}x");
    let err = verifier.verify(&tampered).unwrap_err();
    assert!(err.is_refused());
    assert!(err.to_string().contains("signature"), "{err}");
    assert!(!err.to_string().contains(&tampered));

    // 7. Empty or > 16 KiB token
    assert!(verifier.verify("   ").unwrap_err().is_refused());
    let oversized = "a.".repeat(9000);
    let err = verifier.verify(&oversized).unwrap_err();
    assert!(err.is_refused());
    assert!(
        err.to_string().ends_with("token is empty or too large"),
        "{err}"
    );

    // 8. Non-RS256 alg
    let hs256_header = URL_SAFE_NO_PAD.encode(json!({"alg": "HS256", "kid": "k1"}).to_string());
    let bad_alg = format!("{hs256_header}.e30.sig");
    let err = verifier.verify(&bad_alg).unwrap_err();
    assert!(err.is_refused());
    assert!(
        err.to_string()
            .ends_with("token must be RS256 with a key ID"),
        "{err}"
    );

    // 9. Missing organisation_id -> principal incomplete
    let no_org = fake.mint_token(&FakeTokenOptions {
        organisation_id: String::new(),
        ..valid_opts()
    });
    let err = verifier.verify(&no_org).unwrap_err();
    assert!(err.is_refused());
    assert!(err.to_string().ends_with("principal incomplete"), "{err}");
}

#[test]
fn handles_long_audience_group_derivation_and_jwks_caching_and_rotation_cooldown() {
    let long_aud = "meridian-clinical-records-application-audience-for-staff-portal";
    let fake = FakeCustd::with_config(FakeCustdConfig {
        issuer: "https://login.custd.test".to_owned(),
        environment_id: TEST_ENV.to_owned(),
        application_audience: long_aud.to_owned(),
        ..FakeCustdConfig::default()
    });

    let clock = Arc::new(Mutex::new(SystemTime::now()));
    let clock_ref = Arc::clone(&clock);
    let verifier = fake
        .verifier()
        .with_clock(move || *clock_ref.lock().unwrap());

    let tok1 = fake.mint_token(&valid_opts());
    let principal = verifier.verify(&tok1).expect("long audience token valid");
    assert_eq!(
        principal.groups[0],
        format!("custd-group-{TEST_ENV}-meridian-clinical-records-application-audience-f-b20dcd93")
    );
    // Second call uses cached JWKS (still 1 JWKS fetch).
    assert!(verifier.verify(&tok1).is_ok());
    let jwks_reads = || {
        fake.requests()
            .iter()
            .filter(|r| r.path == "/.well-known/jwks.json")
            .count()
    };
    assert_eq!(jwks_reads(), 1);

    // Rotate key; advance 5s (> 3s cooldown) -> picks up key-2 without restart.
    fake.rotate_signing_key();
    *clock.lock().unwrap() += Duration::from_secs(5);
    let tok2 = fake.mint_token(&valid_opts());
    assert!(verifier.verify(&tok2).is_ok());
    assert_eq!(jwks_reads(), 2);

    // Unknown kid within 3s refetch cooldown does NOT re-hit JWKS and returns Refused.
    let junk_header =
        URL_SAFE_NO_PAD.encode(json!({"alg": "RS256", "kid": "unknown-kid"}).to_string());
    let junk_token = format!("{junk_header}.e30.c2ln");
    let err = verifier.verify(&junk_token).unwrap_err();
    assert!(err.is_refused());
    assert_eq!(jwks_reads(), 2);
}

#[test]
fn verifies_over_real_local_http_jwks_and_surfaces_keys_unavailable() {
    let fake_keys = fake_for("http://127.0.0.1");
    let jwks = fake_keys.jwks_json();
    let server = FakeServer::start(vec![answer(200, &jwks)]);
    let issuer = format!("{}/", server.base_url);

    let fake_signer = fake_for(&issuer);
    let token = fake_signer.mint_token(&valid_opts());

    let verifier = ApplicationTokenVerifier::new(ApplicationTokenVerifierConfig {
        issuer: issuer.clone(),
        audience: TEST_AUD.to_owned(),
        environment_id: TEST_ENV.to_owned(),
        ..ApplicationTokenVerifierConfig::default()
    })
    .unwrap();

    let principal = verifier.verify(&token).expect("HTTP JWKS verify succeeds");
    assert_eq!(principal.subject, TEST_SUBJECT);
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(req.target, "/.well-known/jwks.json");
    assert_eq!(req.header("accept"), Some("application/json"));
    assert!(req.body.is_empty());

    // 503 JWKS -> KeysUnavailable.
    let failing_server = FakeServer::start(vec![answer(503, "down")]);
    let failing_verifier = ApplicationTokenVerifier::new(ApplicationTokenVerifierConfig {
        issuer: failing_server.base_url.clone(),
        audience: TEST_AUD.to_owned(),
        environment_id: TEST_ENV.to_owned(),
        ..ApplicationTokenVerifierConfig::default()
    })
    .unwrap();
    let err = failing_verifier.verify(&token).unwrap_err();
    assert!(err.is_keys_unavailable(), "{err}");
    let _ = failing_server.next();
}

#[test]
fn validates_verifier_config_and_rejects_insecure_urls_or_excessive_leeway() {
    assert!(matches!(
        ApplicationTokenVerifier::new(ApplicationTokenVerifierConfig::default()),
        Err(ApplicationTokenError::InvalidConfig(_))
    ));
    assert!(matches!(
        ApplicationTokenVerifier::new(ApplicationTokenVerifierConfig {
            issuer: "http://remote.example.com".to_owned(),
            audience: TEST_AUD.to_owned(),
            environment_id: TEST_ENV.to_owned(),
            ..ApplicationTokenVerifierConfig::default()
        }),
        Err(ApplicationTokenError::InvalidConfig(_))
    ));
    assert!(matches!(
        ApplicationTokenVerifier::new(ApplicationTokenVerifierConfig {
            issuer: "https://login.custd.test".to_owned(),
            audience: TEST_AUD.to_owned(),
            environment_id: TEST_ENV.to_owned(),
            leeway: Some(Duration::from_secs(121)),
            ..ApplicationTokenVerifierConfig::default()
        }),
        Err(ApplicationTokenError::InvalidConfig(_))
    ));

    // Confirm atomic helper compiles cleanly for any future concurrency checks.
    let counter = AtomicUsize::new(0);
    assert_eq!(counter.load(Ordering::Relaxed), 0);
}
