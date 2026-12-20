//! Replays contract-fixtures/auth-takeover.json and tests CSV parsing and password_hash redaction.

mod support;

use custd_sdk::{
    CustdClient, PrincipalImportRequest, UpdateAuthProjectOrganisationRequest,
    UpsertAuthProjectAccountWebhookRequest, parse_principal_import_csv,
};
use serde_json::{Value, json};
use support::{FakeServer, answer};

const PROJECT_ID: &str = "01950000-0000-7000-8000-000000000020";
const ENV_ID: &str = "01950000-0000-7000-8000-000000000030";
const ORG_ID: &str = "01950000-0000-7000-8000-000000000001";

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/auth-takeover.json");
    serde_json::from_str::<Value>(contents).unwrap()[key].to_string()
}

#[test]
fn auth_takeover_routes_decode_fixtures_and_redact_password_hash() {
    let org_response = json!({
        "organisationId": ORG_ID,
        "slug": "clinic-a",
        "name": "Clinic A",
        "identityPoolId": "pool-1",
        "mfaRequired": true
    });
    let server = FakeServer::start(vec![
        answer(200, &fixture("importResponse")),
        answer(200, &fixture("importResponse")),
        answer(200, &org_response.to_string()),
        answer(200, &fixture("accountWebhook")),
        answer(200, &fixture("accountWebhook")),
    ]);
    let client = CustdClient::new(&server.base_url, "admin-token");

    let import_req: PrincipalImportRequest =
        serde_json::from_str(&fixture("importRequest")).unwrap();
    let dbg = format!("{:?}", import_req.rows[0]);
    assert!(!dbg.contains("$2b$10$"));
    assert!(dbg.contains("<redacted>"));

    let imported = client
        .import_application_principals(PROJECT_ID, ENV_ID, &import_req)
        .unwrap();
    assert_eq!(imported.created, 1);

    let csv = "email,first_name,last_name,password_hash,role,roles\n\
               alice@example.com,\"Alice, MD\",Clinician,$2b$10$hash,member,member|auditor\n";
    let imported_csv = client
        .import_application_principals_csv(PROJECT_ID, ENV_ID, csv)
        .unwrap();
    assert_eq!(imported_csv.total, 1);

    let org_req: UpdateAuthProjectOrganisationRequest =
        serde_json::from_str(&fixture("updateOrganisationRequest")).unwrap();
    let org = client
        .update_auth_project_organisation(PROJECT_ID, ENV_ID, ORG_ID, &org_req)
        .unwrap();
    assert!(org.mfa_required);

    let hook = client
        .get_auth_project_account_webhook(PROJECT_ID, ENV_ID)
        .unwrap();
    assert!(hook.enabled);

    let upsert_req: UpsertAuthProjectAccountWebhookRequest =
        serde_json::from_str(&fixture("accountWebhookUpsertRequest")).unwrap();
    let updated_hook = client
        .upsert_auth_project_account_webhook(PROJECT_ID, ENV_ID, &upsert_req)
        .unwrap();
    assert_eq!(updated_hook.event_types.len(), 4);

    let json_req = server.next();
    assert_eq!(json_req.method, "POST");
    assert_eq!(
        json_req.target,
        format!("/api/v1/admin/auth-projects/{PROJECT_ID}/environments/{ENV_ID}/principals/import")
    );
    assert_eq!(json_req.header("authorization"), Some("Bearer admin-token"));

    let csv_req = server.next();
    assert_eq!(csv_req.method, "POST");
    let csv_body: Value = serde_json::from_str(&csv_req.body).unwrap();
    assert_eq!(csv_body["rows"][0]["firstName"], "Alice, MD");
    assert_eq!(csv_body["rows"][0]["roles"], json!(["member", "auditor"]));

    let patch_req = server.next();
    assert_eq!(patch_req.method, "PATCH");
    assert_eq!(
        patch_req.target,
        format!(
            "/api/v1/admin/auth-projects/{PROJECT_ID}/environments/{ENV_ID}/organisations/{ORG_ID}"
        )
    );
    assert_eq!(
        serde_json::from_str::<Value>(&patch_req.body).unwrap(),
        json!({ "mfaRequired": true })
    );

    let get_hook = server.next();
    assert_eq!(get_hook.method, "GET");
    assert_eq!(
        get_hook.target,
        format!("/api/v1/admin/auth-projects/{PROJECT_ID}/environments/{ENV_ID}/account-webhooks")
    );

    let put_hook = server.next();
    assert_eq!(put_hook.method, "PUT");
    assert_eq!(
        put_hook.target,
        format!("/api/v1/admin/auth-projects/{PROJECT_ID}/environments/{ENV_ID}/account-webhooks")
    );
}

#[test]
fn parse_principal_import_csv_rejects_missing_email_column() {
    assert!(parse_principal_import_csv("first_name,last_name\nAlice,Smith\n").is_err());
    assert!(parse_principal_import_csv("email\n\"unterminated\n").is_err());
}
