//! Deleting an environment, a project or a linked site, and the previews made before.

mod support;

use custd_sdk::{
    AuthProjectDeletionRequest, AuthProjectEnvironmentDeletionRequest, CustdClient, Error,
    LINKED_SITE_CHANGED_CODE, LOGIN_ADDRESS_HELD_CODE,
};
use support::{FakeServer, answer};

const ENVIRONMENT: &str = "/api/v1/admin/auth-projects/project-1/environments/environment-1";
const SHOP: &str = "01957abc-0000-7000-8000-000000000002";
const OWNER: &str = "01957abc-0000-7000-8000-0000000000aa";

fn answering(status: u16, name: &str) -> (CustdClient, FakeServer) {
    let text = std::fs::read_to_string(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../contract-fixtures/auth-project-deletion.json"
    ))
    .unwrap();
    let answers: serde_json::Value = serde_json::from_str(&text).unwrap();
    let server = FakeServer::start(vec![answer(status, &answers[name].to_string())]);
    let client = CustdClient::new(&server.base_url, "t").with_owning_user(OWNER);
    (client, server)
}

fn assert_sent(server: &FakeServer, method: &str, target: &str) {
    let sent = server.next();
    assert_eq!(
        (sent.method.as_str(), sent.target.as_str()),
        (method, target)
    );
    assert_eq!(sent.header("X-Custd-Owning-User-UUID"), Some(OWNER));
}

#[test]
fn previews_name_sites_and_refusal() {
    let (client, server) = answering(200, "environmentPreview");
    let environment = client
        .preview_auth_project_environment_deletion("project-1", "environment-1")
        .unwrap();
    assert_sent(&server, "GET", &format!("{ENVIRONMENT}/deletion-preview"));
    assert_eq!(
        environment.refusal.as_deref(),
        Some(LOGIN_ADDRESS_HELD_CODE)
    );
    assert!(environment.can_delete_linked_sites);
    assert_eq!(environment.linked_sites[0].error_issues, 7);

    let (client, server) = answering(200, "projectPreview");
    let project = client.preview_auth_project_deletion("project-1").unwrap();
    assert_sent(
        &server,
        "GET",
        "/api/v1/admin/auth-projects/project-1/deletion-preview",
    );
    assert_eq!(project.refusal, None);
    assert_eq!(project.released.environments, 1);
}

#[test]
fn deletes_name_linked_sites() {
    let (client, server) = answering(200, "environmentReceipt");
    let request = AuthProjectEnvironmentDeletionRequest {
        confirm_slug: "staging".to_owned(),
        delete_linked_site_uuids: vec![SHOP.to_owned()],
    };
    let environment = client
        .delete_auth_project_environment("project-1", "environment-1", &request)
        .unwrap();
    let sent: serde_json::Value = serde_json::from_str(&server.next().body).unwrap();
    assert_eq!(
        sent,
        serde_json::json!({"confirmSlug": "staging", "deleteLinkedSiteUuids": [SHOP]})
    );
    assert_eq!(environment.deleted_linked_sites[0].site_uuid, SHOP);
    assert_eq!(environment.active_sites[0].name, "Acme blog");

    let (client, server) = answering(200, "projectReceipt");
    let request = AuthProjectDeletionRequest {
        confirm_slug: "acme".to_owned(),
        ..Default::default()
    };
    let project = client.delete_auth_project("project-1", &request).unwrap();
    assert_eq!(server.next().body, r#"{"confirmSlug":"acme"}"#);
    assert_eq!(project.deleted_linked_sites.len(), 1);
    assert_eq!(project.active_sites.len(), 1);
}

#[test]
fn deletes_one_linked_site() {
    let (client, server) = answering(200, "deletedSite");
    let site = client
        .delete_auth_project_linked_site("project-1", "environment-1", SHOP)
        .unwrap();
    assert_sent(
        &server,
        "DELETE",
        &format!("{ENVIRONMENT}/linked-sites/{SHOP}"),
    );
    assert_eq!((site.site_uuid.as_str(), site.error_issues), (SHOP, 7));

    let (client, _server) = answering(409, "linkedSiteChanged");
    let refused = client.delete_auth_project_linked_site("project-1", "environment-1", SHOP);
    let Err(Error::Api(api)) = refused else {
        panic!("a refusal was accepted");
    };
    assert_eq!(api.code(), Some(LINKED_SITE_CHANGED_CODE));
}
