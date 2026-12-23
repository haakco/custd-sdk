//! Replays contract-fixtures/app-hosting.json through declaration round-trip and 1B-b org database endpoints.

mod support;

use custd_sdk::{
    AppHostingDatabase, AppHostingDeclaration, AppHostingEnvironment,
    AppHostingOrgDatabaseRestoreRequest, AppHostingOrgDatabaseRetireRequest, CustdClient,
};
use serde_json::{Value, json};
use support::{FakeServer, answer};

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/app-hosting.json");
    serde_json::from_str::<Value>(contents).unwrap()[key].to_string()
}

fn sent(server: &FakeServer) -> (String, Value) {
    let received = server.next();
    assert_eq!(received.header("authorization"), Some("Bearer admin-token"));
    let body = serde_json::from_str(&received.body).unwrap_or(Value::Null);
    (format!("{} {}", received.method, received.target), body)
}

#[test]
fn declaration_round_trips_per_organisation_and_storage() {
    let raw = fixture("declaration");
    let decl: AppHostingDeclaration = serde_json::from_str(&raw).unwrap();
    assert_eq!(decl.database.as_ref().unwrap().per_organisation, Some(true));
    assert_eq!(decl.database.as_ref().unwrap().storage_gib, Some(8));
    assert_eq!(decl.storage.len(), 1);
    assert_eq!(decl.storage[0].key, "ocr_scratch");
    assert_eq!(decl.storage[0].mount_path, "/data/scratch");
    assert_eq!(decl.storage[0].size_mib, 2048);

    let encoded = serde_json::to_value(&decl).unwrap();
    assert_eq!(encoded["database"]["perOrganisation"], json!(true));
    assert_eq!(encoded["database"]["storageGib"], json!(8));
    let unset_size = serde_json::to_value(AppHostingDatabase::default()).unwrap();
    assert!(unset_size.get("storageGib").is_none());
    assert_eq!(encoded["storage"][0]["key"], json!("ocr_scratch"));
}

#[test]
fn org_database_and_fleet_migration_routes_match_wire_contract() {
    let org_uuid = "019a5a00-0000-7000-8000-000000000101";
    let mig_uuid = "019a5a00-0000-7000-8000-000000000201";
    let env = AppHostingEnvironment {
        company_slug: "acme".to_owned(),
        project_environment_uuid: "env-1".to_owned(),
    };
    let server = FakeServer::start(vec![
        answer(200, &fixture("orgDatabaseList")),
        answer(201, &fixture("orgDatabase")),
        answer(200, &fixture("orgDatabase")),
        answer(202, &fixture("fleetMigration")),
        answer(200, &fixture("fleetMigration")),
        answer(202, &fixture("fleetMigration")),
        answer(202, &fixture("scopedRestore")),
        answer(200, &fixture("orgDatabase")),
    ]);
    let client = CustdClient::new(&server.base_url, "admin-token");

    let list = client.list_app_hosting_org_databases(&env).unwrap();
    assert_eq!(list.org_databases.len(), 1);
    assert!(list.org_databases[0].ready_for_traffic);

    let ensured = client
        .ensure_app_hosting_org_database(&env, org_uuid)
        .unwrap();
    assert_eq!(ensured.hosting_database_uuid.as_deref(), Some("hdb-101"));

    let single = client.app_hosting_org_database(&env, org_uuid).unwrap();
    assert_eq!(single.last_migration_exit_code, Some(0));

    let started = client
        .start_app_hosting_org_database_fleet_migration(&env, Some("5"))
        .unwrap();
    assert_eq!(started.completed_count, 1);

    let read = client
        .app_hosting_org_database_fleet_migration(&env, mig_uuid)
        .unwrap();
    assert_eq!(read.targets.len(), 1);

    let retried = client
        .retry_app_hosting_org_database_fleet_migration(&env, mig_uuid)
        .unwrap();
    assert_eq!(retried.state, "completed");

    let restored = client
        .restore_app_hosting_org_database(
            &env,
            org_uuid,
            &AppHostingOrgDatabaseRestoreRequest {
                recovery_target_time: Some("2026-12-15T17:55:00Z".to_owned()),
                confirm: true,
            },
        )
        .unwrap();
    assert_eq!(restored.status, "queued");
    assert_eq!(restored.phase, "queued");
    assert_eq!(restored.completed_at, None);

    let retired = client
        .retire_app_hosting_org_database(
            &env,
            org_uuid,
            &AppHostingOrgDatabaseRetireRequest {
                retain_days: Some(7),
                confirm: true,
            },
        )
        .unwrap();
    assert_eq!(retired.state, "ready");

    let prefix = "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases";
    assert_eq!(sent(&server), (format!("GET {prefix}"), Value::Null));
    assert_eq!(
        sent(&server),
        (
            format!("POST {prefix}"),
            json!({"organisationUuid": org_uuid})
        )
    );
    assert_eq!(
        sent(&server),
        (format!("GET {prefix}/{org_uuid}"), Value::Null)
    );
    assert_eq!(
        sent(&server),
        (
            format!("POST {prefix}/migrate"),
            json!({"releaseVersion": "5"})
        )
    );
    assert_eq!(
        sent(&server),
        (format!("GET {prefix}/migrations/{mig_uuid}"), Value::Null)
    );
    assert_eq!(
        sent(&server),
        (
            format!("POST {prefix}/migrations/{mig_uuid}/retry"),
            Value::Null
        )
    );
    assert_eq!(
        sent(&server),
        (
            format!("POST {prefix}/{org_uuid}/restore"),
            json!({"recoveryTargetTime": "2026-12-15T17:55:00Z", "confirm": true})
        )
    );
    assert_eq!(
        sent(&server),
        (
            format!("POST {prefix}/{org_uuid}/retire"),
            json!({"retainDays": 7, "confirm": true})
        )
    );
}
