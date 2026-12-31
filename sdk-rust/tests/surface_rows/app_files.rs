//! Surface conformance rows for private organisation files and client S3 buckets.

use custd_sdk::{
    AppFileDownloadQuery, AppFileGrant, AppFileGrantRequest, AppFileIdempotencyLookupResponse,
    AppFileList, AppFileListQuery, AppFileQuotaRequest, AppFileRecord, AppFileReplaceOptions,
    AppFileUploadOptions, AppFileUsage, CreateEnvironmentBucketRequest, EnvironmentBucket,
    EnvironmentBucketCredentialList, EnvironmentBucketList, EnvironmentBucketObjectRestore,
    EnvironmentBucketObjectVersionPage, EnvironmentBucketVersionQuery,
    IssuedEnvironmentBucketCredential, RestoreEnvironmentBucketObjectRequest,
    SqliteBackupCreateRequest, SqliteBackupCreatedDatabaseResponse, SqliteBackupDatabaseResponse,
    SqliteBackupHealthResponse, SqliteBackupIssuedCredentialResponse, SqliteBackupListResponse,
    SqliteBackupOperation, SqliteBackupOperationsResponse, SqliteBackupRequestDownloadRequest,
    UpdateEnvironmentBucketVersioningRequest, download_file,
};

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row, shape};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "files-api POST /api/v1/files/organisations/{orgId}/files",
            "/api/v1/files/organisations/o-1/files?profile=document&filename=a.pdf&declaredContentType=application%2Fpdf",
            |c| {
                let _ = c.custd.upload_file(
                    "o-1",
                    b"abc",
                    &AppFileUploadOptions {
                        profile: Some("document"),
                        filename: Some("a.pdf"),
                        declared_content_type: Some("application/pdf"),
                        idempotency_key: Some("k-1"),
                        content_sha256: Some("s-1"),
                    },
                );
            },
            round_trip::<AppFileRecord>,
        ),
        row(
            "files-api PUT /api/v1/files/organisations/{orgId}/files/{fileId}/content",
            "/api/v1/files/organisations/o-1/files/f-1/content?filename=b.pdf&declaredContentType=application%2Fpdf",
            |c| {
                let _ = c.custd.replace_file_content(
                    "o-1",
                    "f-1",
                    b"xyz",
                    &AppFileReplaceOptions {
                        filename: Some("b.pdf"),
                        declared_content_type: Some("application/pdf"),
                        content_sha256: Some("s-1"),
                    },
                );
            },
            round_trip::<AppFileRecord>,
        ),
        row(
            "files-api GET /api/v1/files/organisations/{orgId}/files",
            "/api/v1/files/organisations/o-1/files?profile=document&limit=10&offset=5",
            |c| {
                let _ = c.custd.list_files(
                    "o-1",
                    &AppFileListQuery {
                        profile: Some("document".to_owned()),
                        limit: Some(10),
                        offset: Some(5),
                    },
                );
            },
            round_trip::<AppFileList>,
        ),
        row(
            "files-api GET /api/v1/files/organisations/{orgId}/files/{fileId}",
            "/api/v1/files/organisations/o-1/files/f-1",
            |c| {
                let _ = c.custd.get_file("o-1", "f-1");
            },
            round_trip::<AppFileRecord>,
        ),
        row(
            "files-api POST /api/v1/files/organisations/{orgId}/files/{fileId}/grants",
            "/api/v1/files/organisations/o-1/files/f-1/grants",
            |c| {
                let _ = c.custd.create_download_grant(
                    "o-1",
                    "f-1",
                    &AppFileGrantRequest {
                        disposition: "attachment".to_owned(),
                        ttl_seconds: 300,
                    },
                );
            },
            round_trip::<AppFileGrant>,
        ),
        row(
            "files-api GET /api/v1/files/downloads/{grantToken}",
            "/api/v1/files/downloads/tok-1?organisationId=o-1&environmentId=e-1",
            |c| {
                let _ = download_file(
                    &c.base_url,
                    "tok-1",
                    &AppFileDownloadQuery {
                        organisation_id: Some("o-1".to_owned()),
                        environment_id: Some("e-1".to_owned()),
                    },
                );
            },
            shape::<String>,
        ),
        bodiless(
            "files-api DELETE /api/v1/files/organisations/{orgId}/files/{fileId}",
            "/api/v1/files/organisations/o-1/files/f-1",
            |c| {
                let _ = c.custd.delete_file("o-1", "f-1");
            },
        ),
        row(
            "files-api GET /api/v1/files/organisations/{orgId}/usage",
            "/api/v1/files/organisations/o-1/usage",
            |c| {
                let _ = c.custd.get_file_usage("o-1");
            },
            round_trip::<AppFileUsage>,
        ),
        row(
            "files-api PUT /api/v1/files/organisations/{orgId}/quota",
            "/api/v1/files/organisations/o-1/quota",
            |c| {
                let _ = c.custd.set_file_quota(
                    "o-1",
                    &AppFileQuotaRequest {
                        max_bytes: 1024,
                        max_files: 10,
                    },
                );
            },
            round_trip::<AppFileUsage>,
        ),
        row(
            "files-api GET /api/v1/files/organisations/{orgId}/export",
            "/api/v1/files/organisations/o-1/export",
            |c| {
                let _ = c.custd.export_organisation_files("o-1");
            },
            shape::<String>,
        ),
        row(
            "files-api POST /api/v1/files/organisations/{orgId}/files/lookup-idempotency",
            "/api/v1/files/organisations/o-1/files/lookup-idempotency",
            |c| {
                let _ = c.custd.lookup_idempotency_keys("o-1", &["k-1".to_owned()]);
            },
            round_trip::<AppFileIdempotencyLookupResponse>,
        ),
        row(
            "files-api POST /api/v1/files/environments/{envId}/buckets",
            "/api/v1/files/environments/e-1/buckets",
            |c| {
                let _ = c.custd.create_bucket(
                    "e-1",
                    &CreateEnvironmentBucketRequest {
                        name: "exports".to_owned(),
                        ..CreateEnvironmentBucketRequest::default()
                    },
                );
            },
            round_trip::<EnvironmentBucket>,
        ),
        row(
            "files-api GET /api/v1/files/environments/{envId}/buckets",
            "/api/v1/files/environments/e-1/buckets",
            |c| {
                let _ = c.custd.list_buckets("e-1");
            },
            round_trip::<EnvironmentBucketList>,
        ),
        row(
            "files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}",
            "/api/v1/files/environments/e-1/buckets/b-1",
            |c| {
                let _ = c.custd.get_bucket("e-1", "b-1");
            },
            round_trip::<EnvironmentBucket>,
        ),
        bodiless(
            "files-api DELETE /api/v1/files/environments/{envId}/buckets/{bucketId}",
            "/api/v1/files/environments/e-1/buckets/b-1",
            |c| {
                let _ = c.custd.delete_bucket("e-1", "b-1");
            },
        ),
        row(
            "files-api PUT /api/v1/files/environments/{envId}/buckets/{bucketId}/versioning",
            "/api/v1/files/environments/e-1/buckets/b-1/versioning",
            |c| {
                let _ = c.custd.update_bucket_versioning(
                    "e-1",
                    "b-1",
                    &UpdateEnvironmentBucketVersioningRequest {
                        versioning: "enabled".to_owned(),
                        noncurrent_retention_days: Some(30),
                    },
                );
            },
            round_trip::<EnvironmentBucket>,
        ),
        row(
            "files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}/versions",
            "/api/v1/files/environments/e-1/buckets/b-1/versions?prefix=p%2F&keyMarker=k&versionIdMarker=v&limit=5",
            |c| {
                let _ = c.custd.list_bucket_versions(
                    "e-1",
                    "b-1",
                    &EnvironmentBucketVersionQuery {
                        prefix: Some("p/".to_owned()),
                        key_marker: Some("k".to_owned()),
                        version_id_marker: Some("v".to_owned()),
                        limit: Some(5),
                    },
                );
            },
            round_trip::<EnvironmentBucketObjectVersionPage>,
        ),
        row(
            "files-api POST /api/v1/files/environments/{envId}/buckets/{bucketId}/restore",
            "/api/v1/files/environments/e-1/buckets/b-1/restore",
            |c| {
                let _ = c.custd.restore_bucket_object(
                    "e-1",
                    "b-1",
                    &RestoreEnvironmentBucketObjectRequest {
                        key: "a".to_owned(),
                        version_id: "v-1".to_owned(),
                        confirm: true,
                    },
                );
            },
            round_trip::<EnvironmentBucketObjectRestore>,
        ),
        row(
            "files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials",
            "/api/v1/files/environments/e-1/buckets/b-1/credentials",
            |c| {
                let _ = c.custd.list_bucket_credentials("e-1", "b-1");
            },
            round_trip::<EnvironmentBucketCredentialList>,
        ),
        row(
            "files-api POST /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials",
            "/api/v1/files/environments/e-1/buckets/b-1/credentials",
            |c| {
                let _ = c.custd.issue_bucket_credential("e-1", "b-1");
            },
            round_trip::<IssuedEnvironmentBucketCredential>,
        ),
        bodiless(
            "files-api DELETE /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials/{credentialId}",
            "/api/v1/files/environments/e-1/buckets/b-1/credentials/c-1",
            |c| {
                let _ = c.custd.revoke_bucket_credential("e-1", "b-1", "c-1");
            },
        ),
        row(
            "files-api POST /api/v1/files/environments/{envId}/sqlite-backups",
            "/api/v1/files/environments/e-1/sqlite-backups",
            |c| {
                let _ = c.custd.create_sqlite_backup(
                    "e-1",
                    &SqliteBackupCreateRequest {
                        name: "orders-db".to_owned(),
                        db_path_hint: Some("/data/orders.db".to_owned()),
                        purchase_key: None,
                    },
                );
            },
            round_trip::<SqliteBackupCreatedDatabaseResponse>,
        ),
        row(
            "files-api GET /api/v1/files/environments/{envId}/sqlite-backups",
            "/api/v1/files/environments/e-1/sqlite-backups",
            |c| {
                let _ = c.custd.list_sqlite_backups("e-1");
            },
            round_trip::<SqliteBackupListResponse>,
        ),
        row(
            "files-api GET /api/v1/files/environments/{envId}/sqlite-backups/health",
            "/api/v1/files/environments/e-1/sqlite-backups/health",
            |c| {
                let _ = c.custd.get_sqlite_backups_health("e-1");
            },
            round_trip::<SqliteBackupHealthResponse>,
        ),
        row(
            "files-api GET /api/v1/files/environments/{envId}/sqlite-backups/{backupId}",
            "/api/v1/files/environments/e-1/sqlite-backups/bkp-1",
            |c| {
                let _ = c.custd.get_sqlite_backup("e-1", "bkp-1");
            },
            round_trip::<SqliteBackupDatabaseResponse>,
        ),
        row(
            "files-api DELETE /api/v1/files/environments/{envId}/sqlite-backups/{backupId}",
            "/api/v1/files/environments/e-1/sqlite-backups/bkp-1",
            |c| {
                let _ = c.custd.delete_sqlite_backup("e-1", "bkp-1");
            },
            round_trip::<SqliteBackupDatabaseResponse>,
        ),
        row(
            "files-api POST /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/credentials",
            "/api/v1/files/environments/e-1/sqlite-backups/bkp-1/credentials",
            |c| {
                let _ = c.custd.rotate_sqlite_backup_credential("e-1", "bkp-1");
            },
            round_trip::<SqliteBackupIssuedCredentialResponse>,
        ),
        bodiless(
            "files-api DELETE /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/credentials/{credentialId}",
            "/api/v1/files/environments/e-1/sqlite-backups/bkp-1/credentials/c-1",
            |c| {
                let _ = c
                    .custd
                    .revoke_sqlite_backup_credential("e-1", "bkp-1", "c-1");
            },
        ),
        row(
            "files-api POST /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/downloads",
            "/api/v1/files/environments/e-1/sqlite-backups/bkp-1/downloads",
            |c| {
                let _ = c.custd.request_sqlite_backup_download(
                    "e-1",
                    "bkp-1",
                    Some(&SqliteBackupRequestDownloadRequest {
                        target_timestamp: Some("2026-12-30T14:30:00Z".to_owned()),
                    }),
                );
            },
            round_trip::<SqliteBackupOperation>,
        ),
        row(
            "files-api GET /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/operations",
            "/api/v1/files/environments/e-1/sqlite-backups/bkp-1/operations",
            |c| {
                let _ = c.custd.list_sqlite_backup_operations("e-1", "bkp-1");
            },
            round_trip::<SqliteBackupOperationsResponse>,
        ),
        row(
            "files-api POST /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/verify",
            "/api/v1/files/environments/e-1/sqlite-backups/bkp-1/verify",
            |c| {
                let _ = c.custd.trigger_sqlite_backup_verify("e-1", "bkp-1");
            },
            round_trip::<SqliteBackupOperation>,
        ),
    ]
}
