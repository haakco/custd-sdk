//! First-time setup of a sign-in domain, and the refusal at the company's login address limit.

mod support;

use custd_sdk::{
    AUTH_DOMAIN_LIMIT_REACHED_CODE, AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE, ApiError, AuthDomainBinding,
    AuthDomainBindingStatus, AuthDomainMintRequest, AuthDomainSetupState, AuthDomainSetupStepName,
    AuthDomainSetupStepReason, AuthDomainSetupStepState, AuthDomainSetupUsers, CustdClient, Error,
    LoginAddressLimitUpdateRequest, LoginAddressStatus, ReleaseAuthDomainRequest,
};
use support::{FakeServer, answer};

fn fixture(name: &str) -> String {
    std::fs::read_to_string(format!(
        "{}/../contract-fixtures/{name}",
        env!("CARGO_MANIFEST_DIR")
    ))
    .unwrap()
}

fn read(name: &str) -> AuthDomainBinding {
    let bindings: serde_json::Value =
        serde_json::from_str(&fixture("auth-domain-setup.json")).unwrap();
    let server = FakeServer::start(vec![answer(200, &bindings[name].to_string())]);
    CustdClient::new(&server.base_url, "t")
        .get_auth_project_domain("project-1", "environment-1")
        .unwrap()
}

fn refusal(status: u16, body: &str) -> ApiError {
    let server = FakeServer::start(vec![answer(status, body)]);
    let request = AuthDomainMintRequest {
        label: "acme".to_owned(),
    };
    let result = CustdClient::new(&server.base_url, "t").mint_auth_project_domain(
        "project-1",
        "environment-1",
        &request,
    );
    let Err(Error::Api(api)) = result else {
        panic!("a refusal was accepted");
    };
    api
}

#[test]
fn accepted_address_without_a_slot_is_pending_with_the_step_that_waits() {
    let binding = read("waitingForSlot");

    assert_eq!(binding.slot_ref, None);
    assert_eq!(binding.status, AuthDomainBindingStatus::Pending);
    let setup = binding.setup.unwrap();
    assert_eq!(setup.state, AuthDomainSetupState::InProgress);
    assert!(setup.slow);
    let names: Vec<_> = setup.steps.iter().map(|step| step.name).collect();
    assert_eq!(
        names,
        [
            AuthDomainSetupStepName::Directory,
            AuthDomainSetupStepName::Service,
            AuthDomainSetupStepName::Address,
            AuthDomainSetupStepName::LoginPage,
        ]
    );
    assert_eq!(
        setup.steps[0].reason,
        Some(AuthDomainSetupStepReason::CapacityUnavailable)
    );
    assert_eq!(setup.steps[1].state, AuthDomainSetupStepState::Waiting);
    assert_eq!(setup.steps[1].reason, None);
}

#[test]
fn setup_ends_as_ready_or_as_failed_with_a_reason() {
    let ready = read("ready").setup.unwrap();
    assert_eq!(ready.state, AuthDomainSetupState::Ready);
    assert_eq!(ready.finished_at.as_deref(), Some("2026-12-24T09:00:24Z"));

    let failed = read("failed").setup.unwrap();
    assert_eq!(failed.state, AuthDomainSetupState::Failed);
    assert_eq!(failed.steps[2].state, AuthDomainSetupStepState::Failed);
    assert_eq!(
        failed.steps[2].reason,
        Some(AuthDomainSetupStepReason::DnsRecordMissing)
    );
}

#[test]
fn setup_tells_whether_people_were_restored() {
    let again = read("setUpAgain").setup.unwrap();
    assert_eq!(again.users, Some(AuthDomainSetupUsers::Restored));
    assert_eq!(
        again.steps[0].reason,
        Some(AuthDomainSetupStepReason::PreviousServiceRestoring)
    );
    let ready = read("ready").setup.unwrap();
    assert_eq!(ready.users, Some(AuthDomainSetupUsers::Empty));
    assert_eq!(read("waitingForSlot").setup.unwrap().users, None);
    assert_eq!(read("removed").status, AuthDomainBindingStatus::Retired);
}

#[test]
fn address_without_setup_and_values_a_newer_custd_adds() {
    assert_eq!(read("withoutSetup").setup, None);

    let later = read("addedLater").setup.unwrap();
    assert_eq!(later.state, AuthDomainSetupState::Unknown);
    assert_eq!(later.users, Some(AuthDomainSetupUsers::Unknown));
    assert_eq!(later.steps[0].name, AuthDomainSetupStepName::Unknown);
    assert_eq!(later.steps[0].state, AuthDomainSetupStepState::Unknown);
    assert_eq!(
        later.steps[0].reason,
        Some(AuthDomainSetupStepReason::Unknown)
    );
}

#[test]
fn limit_refusal_carries_used_and_limit() {
    let api = refusal(409, &fixture("auth-domain-limit-reached-problem.json"));
    assert_eq!(api.code(), Some(AUTH_DOMAIN_LIMIT_REACHED_CODE));
    assert_eq!((api.used(), api.limit()), (Some(12), Some(10)));

    let other = refusal(403, &fixture("machine-access-blocked-problem.json"));
    assert_eq!((other.used(), other.limit()), (None, None));
    assert_eq!(other.retry_at(), None);

    let often = refusal(409, &fixture("auth-domain-set-up-too-often-problem.json"));
    assert_eq!(often.code(), Some(AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE));
    assert_eq!(often.retry_at(), Some("2026-12-31T09:30:00Z"));
}

#[test]
fn limit_update_sends_the_limit_and_reads_who_holds_addresses() {
    let server = FakeServer::start(vec![answer(
        200,
        r#"{"companySlug":"acme","limit":12,"used":1,"isDefault":false,"addresses":[{
            "projectId":"project-1","projectName":"Shop","environmentId":"environment-1",
            "environmentName":"Production","host":"acme.auth.custd.com","status":"active"}]}"#,
    )]);
    let client = CustdClient::new(&server.base_url, "t");

    let read = client
        .update_login_address_limit("acme", &LoginAddressLimitUpdateRequest { limit: 12 })
        .unwrap();

    assert_eq!((read.limit, read.used, read.is_default), (12, 1, false));
    assert_eq!(read.addresses[0].status, LoginAddressStatus::Active);
    let received = server.next();
    assert_eq!(received.method, "PUT");
    assert_eq!(
        received.target,
        "/api/v1/admin/tenants/acme/login-address-limit"
    );
    assert_eq!(received.header("authorization"), Some("Bearer t"));
    assert!(!received.headers.is_empty());
    assert_eq!(received.body, r#"{"limit":12}"#);
}

#[test]
fn release_names_the_address_with_all_digits_or_sends_no_body() {
    let created_at = "2026-12-24T01:02:03.456789Z";
    let mut binding: serde_json::Value = serde_json::from_str::<serde_json::Value>(&fixture(
        "auth-domain-setup.json",
    ))
    .unwrap()["removed"]
        .clone();
    binding["createdAt"] = created_at.into();
    let body = binding.to_string();
    let server = FakeServer::start(vec![answer(200, &body), answer(200, &body)]);
    let client = CustdClient::new(&server.base_url, "t");

    let current = client
        .release_auth_project_domain("project-1", "environment-1", None)
        .unwrap();
    let named = ReleaseAuthDomainRequest {
        created_at: Some(current.created_at),
    };
    client
        .release_auth_project_domain("project-1", "environment-1", Some(&named))
        .unwrap();

    assert_eq!(server.next().body, "");
    assert_eq!(
        server.next().body,
        format!(r#"{{"createdAt":"{created_at}"}}"#)
    );
}
