//! Tests all 21 Files & Buckets operations, resumable bulk_import_files chunking/concurrency,
//! and secret redaction in Debug output.

mod support;

use custd_sdk::{
    AppFileDownloadQuery, AppFileGrantRequest, AppFileListQuery, AppFileQuotaRequest,
    AppFileReplaceOptions, AppFileUploadOptions, BULK_IMPORT_MAX_LOOKUP_KEYS, BulkImportItem,
    BulkImportOptions, CreateEnvironmentBucketRequest, CustdClient, EnvironmentBucketVersionQuery,
    RestoreEnvironmentBucketObjectRequest, UpdateEnvironmentBucketVersioningRequest, download_file,
};
use serde_json::{Value, json};
use support::{Answer, FakeServer, answer};

const ORG_ID: &str = "01950000-0000-7000-8000-000000000001";
const ENV_ID: &str = "01950000-0000-7000-8000-000000000030";
const FILE_ID: &str = "01950000-0000-7000-8000-000000000101";
const BUCKET_ID: &str = "01950000-0000-7000-8000-000000000301";
const CRED_ID: &str = "01950000-0000-7000-8000-000000000401";

fn file_json(file_id: &str) -> Value {
    json!({
        "fileId": file_id,
        "companyId": "01950000-0000-7000-8000-000000000010",
        "projectId": "01950000-0000-7000-8000-000000000020",
        "environmentId": ENV_ID,
        "organisationId": ORG_ID,
        "currentVersionId": "01950000-0000-7000-8000-000000000201",
        "profile": "document",
        "originalFilename": "intake.pdf",
        "byteSize": 11,
        "sha256Hex": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "declaredContentType": "application/pdf",
        "detectedContentType": "application/pdf",
        "createdBySubject": "client:app-server-1",
        "createdAt": "2026-12-18T12:00:00Z",
        "updatedAt": "2026-12-18T12:00:00Z"
    })
}

fn bucket_json() -> Value {
    json!({
        "bucketId": BUCKET_ID,
        "companyId": "01950000-0000-7000-8000-000000000010",
        "projectId": "01950000-0000-7000-8000-000000000020",
        "environmentId": ENV_ID,
        "name": "client-exports",
        "bucketName": "env-client-exports",
        "status": "ready",
        "encryption": "aes256",
        "createdBySubject": "client:app-server-1",
        "createdAt": "2026-12-18T12:00:00Z",
        "updatedAt": "2026-12-18T12:00:00Z",
        "versioning": {
            "mode": "enabled",
            "state": "applied",
            "noncurrentRetentionDays": 14
        }
    })
}

#[test]
fn file_routes_send_headers_and_decode_canonical_contract() {
    let usage_json = json!({
        "companyId": "01950000-0000-7000-8000-000000000010",
        "environmentId": ENV_ID,
        "organisationId": ORG_ID,
        "usedBytes": 1024,
        "fileCount": 1,
        "maxBytes": 1073741824,
        "maxFiles": 10000,
        "packageMaxBytes": 42949672960_i64,
        "packageMaxFiles": 100000
    });
    let grant_json = json!({
        "grantToken": "super-secret-grant",
        "downloadUrl": "/api/v1/files/downloads/super-secret-grant",
        "disposition": "attachment",
        "expiresAt": "2026-12-18T12:05:00Z"
    });
    let server = FakeServer::start(vec![
        answer(201, &file_json(FILE_ID).to_string()),
        answer(200, &file_json(FILE_ID).to_string()),
        answer(
            200,
            &json!({ "files": [file_json(FILE_ID)], "total": 1 }).to_string(),
        ),
        answer(200, &file_json(FILE_ID).to_string()),
        answer(201, &grant_json.to_string()),
        Answer {
            status: 200,
            headers: vec![
                ("Content-Type", "application/pdf"),
                ("Content-Disposition", "attachment; filename=\"intake.pdf\""),
            ],
            body: "hello bytes".to_owned(),
        },
        answer(204, ""),
        answer(200, &usage_json.to_string()),
        answer(200, &usage_json.to_string()),
        Answer {
            status: 200,
            headers: vec![("Content-Type", "application/gzip")],
            body: "archive".to_owned(),
        },
        answer(
            200,
            &json!({ "matches": [{ "idempotencyKey": "wm6:1", "file": file_json(FILE_ID) }] })
                .to_string(),
        ),
    ]);
    let client = CustdClient::new(&server.base_url, "app-server-token");
    let sha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    let uploaded = client
        .upload_file(
            ORG_ID,
            b"hello bytes",
            &AppFileUploadOptions {
                profile: Some("document"),
                filename: Some("intake.pdf"),
                declared_content_type: Some("application/pdf"),
                idempotency_key: Some("wm6:1"),
                content_sha256: Some(sha),
            },
        )
        .unwrap();
    assert_eq!(uploaded.file_id, FILE_ID);

    let replaced = client
        .replace_file_content(
            ORG_ID,
            FILE_ID,
            b"new bytes",
            &AppFileReplaceOptions {
                filename: Some("intake-v2.pdf"),
                declared_content_type: Some("application/pdf"),
                content_sha256: Some(sha),
            },
        )
        .unwrap();
    assert_eq!(replaced.original_filename, "intake.pdf");

    let list = client
        .list_files(
            ORG_ID,
            &AppFileListQuery {
                profile: Some("document".to_owned()),
                limit: Some(25),
                offset: Some(0),
            },
        )
        .unwrap();
    assert_eq!(list.total, 1);
    assert_eq!(list.files.len(), 1);

    assert_eq!(client.get_file(ORG_ID, FILE_ID).unwrap().file_id, FILE_ID);

    let grant = client
        .create_download_grant(
            ORG_ID,
            FILE_ID,
            &AppFileGrantRequest {
                disposition: "attachment".to_owned(),
                ttl_seconds: 300,
            },
        )
        .unwrap();
    assert_eq!(grant.disposition, "attachment");
    assert!(!format!("{grant:?}").contains("super-secret-grant"));

    let dl = download_file(
        &server.base_url,
        "grant-tok",
        &AppFileDownloadQuery {
            organisation_id: Some(ORG_ID.to_owned()),
            environment_id: Some(ENV_ID.to_owned()),
        },
    )
    .unwrap();
    assert_eq!(dl.bytes, b"hello bytes");
    assert_eq!(dl.content_type, "application/pdf");

    client.delete_file(ORG_ID, FILE_ID).unwrap();

    let usage = client.get_file_usage(ORG_ID).unwrap();
    assert_eq!(usage.package_max_bytes, 42949672960);
    assert_eq!(usage.package_max_files, 100000);

    let quota = client
        .set_file_quota(
            ORG_ID,
            &AppFileQuotaRequest {
                max_bytes: 1024,
                max_files: 10,
            },
        )
        .unwrap();
    assert_eq!(quota.max_files, 10000);

    let export = client.export_organisation_files(ORG_ID).unwrap();
    assert_eq!(export.bytes, b"archive");

    let lookup = client
        .lookup_idempotency_keys(ORG_ID, &["wm6:1".to_owned(), "wm6:2".to_owned()])
        .unwrap();
    assert_eq!(lookup.matches.len(), 1);
    assert_eq!(lookup.matches[0].idempotency_key, "wm6:1");

    let req1 = server.next();
    assert_eq!(req1.method, "POST");
    assert_eq!(
        req1.target,
        format!(
            "/api/v1/files/organisations/{ORG_ID}/files?profile=document&filename=intake.pdf&declaredContentType=application%2Fpdf"
        )
    );
    assert_eq!(req1.header("idempotency-key"), Some("wm6:1"));
    assert_eq!(req1.header("x-content-sha256"), Some(sha));

    let req2 = server.next();
    assert_eq!(req2.method, "PUT");
    assert_eq!(req2.header("x-content-sha256"), Some(sha));

    let download = std::iter::repeat_with(|| server.next())
        .find(|sent| sent.target.starts_with("/api/v1/files/downloads/"))
        .unwrap();
    assert_eq!(download.header("authorization"), None);
}

#[test]
fn bucket_routes_and_credential_debug_redaction() {
    let issued_json = json!({
        "credentialId": CRED_ID,
        "accessKeyId": "AKIAEXAMPLE",
        "secretAccessKey": "ultra-secret-s3-key",
        "accessKeyHint": "AKIA...MPLE",
        "state": "active",
        "createdAt": "2026-12-18T12:00:00Z",
        "connection": {
            "endpoint": "https://fsn1.your-objectstorage.com",
            "bucket": "env-client-exports",
            "region": "fsn1",
            "pathStyle": true
        }
    });
    let server = FakeServer::start(vec![
        answer(201, &bucket_json().to_string()),
        answer(200, &json!({ "buckets": [bucket_json()] }).to_string()),
        answer(200, &bucket_json().to_string()),
        answer(200, &bucket_json().to_string()),
        answer(
            200,
            &json!({
                "versions": [{
                    "key": "path/to/object.bin",
                    "versionId": "ver-1",
                    "isLatest": true,
                    "isDeleteMarker": false,
                    "size": 42
                }],
                "truncated": false
            })
            .to_string(),
        ),
        answer(
            200,
            &json!({
                "key": "path/to/object.bin",
                "sourceVersionId": "ver-1",
                "restoredVersionId": "ver-2",
                "restoredAt": "2026-12-18T12:00:00Z"
            })
            .to_string(),
        ),
        answer(200, &json!({ "credentials": [] }).to_string()),
        answer(201, &issued_json.to_string()),
        answer(204, ""),
        answer(204, ""),
    ]);
    let client = CustdClient::new(&server.base_url, "app-server-token");

    let created = client
        .create_bucket(
            ENV_ID,
            &CreateEnvironmentBucketRequest {
                name: "client-exports".to_owned(),
                maximum_bytes: Some(1024),
                versioning: Some("enabled".to_owned()),
                noncurrent_retention_days: Some(14),
                ..CreateEnvironmentBucketRequest::default()
            },
        )
        .unwrap();
    assert_eq!(created.bucket_id, BUCKET_ID);
    assert_eq!(client.list_buckets(ENV_ID).unwrap().buckets.len(), 1);
    assert_eq!(
        client.get_bucket(ENV_ID, BUCKET_ID).unwrap().name,
        "client-exports"
    );

    client
        .update_bucket_versioning(
            ENV_ID,
            BUCKET_ID,
            &UpdateEnvironmentBucketVersioningRequest {
                versioning: "enabled".to_owned(),
                noncurrent_retention_days: Some(30),
            },
        )
        .unwrap();

    let versions = client
        .list_bucket_versions(
            ENV_ID,
            BUCKET_ID,
            &EnvironmentBucketVersionQuery {
                prefix: Some("path/".to_owned()),
                key_marker: Some("k".to_owned()),
                version_id_marker: Some("v".to_owned()),
                limit: Some(10),
            },
        )
        .unwrap();
    assert_eq!(versions.versions.len(), 1);

    let restored = client
        .restore_bucket_object(
            ENV_ID,
            BUCKET_ID,
            &RestoreEnvironmentBucketObjectRequest {
                key: "path/to/object.bin".to_owned(),
                version_id: "ver-1".to_owned(),
                confirm: true,
            },
        )
        .unwrap();
    assert_eq!(restored.source_version_id, "ver-1");

    assert!(
        client
            .list_bucket_credentials(ENV_ID, BUCKET_ID)
            .unwrap()
            .credentials
            .is_empty()
    );
    let cred = client.issue_bucket_credential(ENV_ID, BUCKET_ID).unwrap();
    assert_eq!(cred.secret_access_key, "ultra-secret-s3-key");
    let debug = format!("{cred:?}");
    assert!(!debug.contains("ultra-secret-s3-key"));
    assert!(debug.contains("<redacted>"));

    client
        .revoke_bucket_credential(ENV_ID, BUCKET_ID, CRED_ID)
        .unwrap();
    client.delete_bucket(ENV_ID, BUCKET_ID).unwrap();
}

#[test]
fn bulk_import_files_chunks_lookup_at_500_skips_existing_and_uploads_rest() {
    let total = BULK_IMPORT_MAX_LOOKUP_KEYS + 2;
    let items: Vec<BulkImportItem> = (0..total)
        .map(|i| BulkImportItem {
            idempotency_key: format!("key-{i}"),
            bytes: format!("data-{i}").into_bytes(),
            profile: Some("document".to_owned()),
            filename: Some(format!("doc-{i}.txt")),
            declared_content_type: Some("text/plain".to_owned()),
            content_sha256: None,
        })
        .collect();

    // First lookup matches keys 0..500; second lookup matches nothing; 2 items upload.
    let first_matches: Vec<Value> = (0..BULK_IMPORT_MAX_LOOKUP_KEYS)
        .map(|i| json!({ "idempotencyKey": format!("key-{i}"), "file": file_json(&format!("f-{i}")) }))
        .collect();

    let server = FakeServer::start(vec![
        answer(200, &json!({ "matches": first_matches }).to_string()),
        answer(200, &json!({ "matches": [] }).to_string()),
        answer(201, &file_json("uploaded-500").to_string()),
        answer(201, &file_json("uploaded-501").to_string()),
    ]);
    let client = CustdClient::new(&server.base_url, "app-server-token");

    let result = client
        .bulk_import_files(ORG_ID, &items, &BulkImportOptions::default())
        .unwrap();
    assert_eq!(result.total, total);
    assert_eq!(result.skipped.len(), BULK_IMPORT_MAX_LOOKUP_KEYS);
    assert_eq!(result.uploaded.len(), 2);
    assert!(result.failed.is_empty());

    let req1 = server.next();
    let req2 = server.next();
    let b1: Value = serde_json::from_str(&req1.body).unwrap();
    let b2: Value = serde_json::from_str(&req2.body).unwrap();
    assert_eq!(
        b1["keys"].as_array().unwrap().len(),
        BULK_IMPORT_MAX_LOOKUP_KEYS
    );
    assert_eq!(b2["keys"].as_array().unwrap().len(), 2);
}
