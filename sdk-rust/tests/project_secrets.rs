//! Replays contract-fixtures/project-secrets.json and verifies secret values are redacted in Debug.

mod support;

use custd_sdk::{CreateProjectSecretBindingRequest, CustdClient, PutProjectSecretRequest};
use serde_json::Value;
use support::{FakeServer, answer};

const PROJECT_ID: &str = "01950000-0000-7000-8000-000000000020";
const ENV_ID: &str = "01950000-0000-7000-8000-000000000030";
const COMPANY_ID: &str = "01950000-0000-7000-8000-000000000010";
const SECRET_ID: &str = "01950000-0000-7000-8000-000000000801";
const BINDING_ID: &str = "01950000-0000-7000-8000-000000000803";

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/project-secrets.json");
    serde_json::from_str::<Value>(contents).unwrap()[key].to_string()
}

#[test]
fn project_secrets_routes_and_debug_redaction() {
    let server = FakeServer::start(vec![
        answer(201, &fixture("secretMetadata")),
        answer(200, &fixture("listSecretsResponse")),
        answer(201, &fixture("bindingMetadata")),
        answer(200, &fixture("revokeBindingResponse")),
        answer(200, &fixture("deleteSecretResponse")),
    ]);
    let client = CustdClient::new(&server.base_url, "app-server-token");

    let put_req: PutProjectSecretRequest =
        serde_json::from_str(&fixture("putSecretRequest")).unwrap();
    let dbg = format!("{put_req:?}");
    assert!(!dbg.contains("sk-example-never-returned"));
    assert!(dbg.contains("<redacted>"));

    let put = client
        .put_project_secret(
            PROJECT_ID,
            ENV_ID,
            "openai-vision",
            Some(COMPANY_ID),
            &put_req,
        )
        .unwrap();
    assert_eq!(put.secret_id, SECRET_ID);

    assert!(
        client
            .list_project_secrets(PROJECT_ID, ENV_ID, Some(COMPANY_ID))
            .unwrap()
            .secrets
            .is_empty()
    );

    let binding_req: CreateProjectSecretBindingRequest =
        serde_json::from_str(&fixture("createBindingRequest")).unwrap();
    let binding = client
        .create_project_secret_binding(
            PROJECT_ID,
            ENV_ID,
            SECRET_ID,
            Some(COMPANY_ID),
            &binding_req,
        )
        .unwrap();
    assert_eq!(binding.binding_id, BINDING_ID);

    let revoked = client
        .revoke_project_secret_binding(PROJECT_ID, ENV_ID, SECRET_ID, BINDING_ID, Some(COMPANY_ID))
        .unwrap();
    assert!(revoked.revoked);

    let deleted = client
        .delete_project_secret(PROJECT_ID, ENV_ID, SECRET_ID, Some(COMPANY_ID))
        .unwrap();
    assert!(deleted.deleted);
    assert_eq!(deleted.deleted_objects, 1);

    let expected = [
        (
            "PUT",
            format!(
                "/api/v1/project-secrets/projects/{PROJECT_ID}/environments/{ENV_ID}/secrets/openai-vision?companyId={COMPANY_ID}"
            ),
        ),
        (
            "GET",
            format!(
                "/api/v1/project-secrets/projects/{PROJECT_ID}/environments/{ENV_ID}/secrets?companyId={COMPANY_ID}"
            ),
        ),
        (
            "POST",
            format!(
                "/api/v1/project-secrets/projects/{PROJECT_ID}/environments/{ENV_ID}/secrets/{SECRET_ID}/bindings?companyId={COMPANY_ID}"
            ),
        ),
        (
            "DELETE",
            format!(
                "/api/v1/project-secrets/projects/{PROJECT_ID}/environments/{ENV_ID}/secrets/{SECRET_ID}/bindings/{BINDING_ID}?companyId={COMPANY_ID}"
            ),
        ),
        (
            "DELETE",
            format!(
                "/api/v1/project-secrets/projects/{PROJECT_ID}/environments/{ENV_ID}/secrets/{SECRET_ID}?companyId={COMPANY_ID}"
            ),
        ),
    ];
    for (method, target) in expected {
        let req = server.next();
        assert_eq!(req.method, method);
        assert_eq!(req.target, target);
        assert_eq!(req.header("authorization"), Some("Bearer app-server-token"));
        if method == "GET" || method == "DELETE" {
            assert!(req.body.is_empty());
        }
    }
}
