//! Private organisation files, signed download grants, package-bounded quotas, resumable bulk
//! imports, and client-facing S3 buckets (`/api/v1/files/...`).

use std::collections::{BTreeMap, BTreeSet};
use std::fmt;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use crate::api_path::{NO_BODY, api_path};
use crate::client::{CustdClient, IDEMPOTENCY_KEY, decode};
use crate::measurement::null_as_empty;
use crate::transport::{HttpResponse, Method, percent_encode};
use crate::{Error, Result};

/// Maximum number of idempotency keys sent in a single `lookup_idempotency_keys` request.
pub const BULK_IMPORT_MAX_LOOKUP_KEYS: usize = 500;

/// Default bounded worker count used by [`CustdClient::bulk_import_files`].
pub const BULK_IMPORT_DEFAULT_CONCURRENCY: usize = 4;

const CONTENT_SHA256_HEADER: &str = "X-Content-SHA256";
const OCTET_STREAM: &str = "application/octet-stream";

/// Active private file and current version metadata.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileRecord {
    pub file_id: String,
    pub company_id: String,
    pub project_id: String,
    pub environment_id: String,
    pub organisation_id: String,
    pub current_version_id: String,
    pub profile: String,
    pub original_filename: String,
    pub byte_size: i64,
    pub sha256_hex: String,
    pub declared_content_type: String,
    pub detected_content_type: String,
    pub created_by_subject: String,
    pub created_at: String,
    pub updated_at: String,
}

/// A page of active organisation files and the total matching count.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub files: Vec<AppFileRecord>,
    pub total: i64,
}

/// Optional filters and pagination for listing organisation files.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AppFileListQuery {
    pub profile: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

/// Optional metadata and idempotency headers for uploading a private file.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AppFileUploadOptions<'a> {
    pub profile: Option<&'a str>,
    pub filename: Option<&'a str>,
    pub declared_content_type: Option<&'a str>,
    pub idempotency_key: Option<&'a str>,
    pub content_sha256: Option<&'a str>,
}

/// Optional metadata and digest verification header for replacing a file's content.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AppFileReplaceOptions<'a> {
    pub filename: Option<&'a str>,
    pub declared_content_type: Option<&'a str>,
    pub content_sha256: Option<&'a str>,
}

/// Request minting a short-lived signed download grant.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileGrantRequest {
    pub disposition: String,
    pub ttl_seconds: i64,
}

/// A minted signed download grant and relative download URL.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileGrant {
    pub grant_token: String,
    pub download_url: String,
    pub disposition: String,
    pub expires_at: String,
}

impl fmt::Debug for AppFileGrant {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppFileGrant")
            .field("grant_token", &"<redacted>")
            .field("download_url", &"<redacted>")
            .field("disposition", &self.disposition)
            .field("expires_at", &self.expires_at)
            .finish()
    }
}

/// Optional tenant assertions passed when downloading via a signed grant token.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AppFileDownloadQuery {
    pub organisation_id: Option<String>,
    pub environment_id: Option<String>,
}

/// Downloaded file or archive bytes together with response metadata headers.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppFileDownload {
    pub content_type: String,
    pub content_disposition: Option<String>,
    pub bytes: Vec<u8>,
}

/// Storage usage and effective quota limits for an organisation, including package ceilings.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileUsage {
    pub company_id: String,
    pub environment_id: String,
    pub organisation_id: String,
    pub used_bytes: i64,
    pub file_count: i64,
    pub max_bytes: i64,
    pub max_files: i64,
    pub package_max_bytes: i64,
    pub package_max_files: i64,
}

/// Request updating an organisation's byte and file-count storage quota within package bounds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileQuotaRequest {
    pub max_bytes: i64,
    pub max_files: i64,
}

/// Request body for batch idempotency-key lookup.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileIdempotencyLookupRequest {
    pub keys: Vec<String>,
}

/// One existing active file matched by its upload idempotency key.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileIdempotencyMatch {
    pub idempotency_key: String,
    pub file: AppFileRecord,
}

/// Active files matched during a batch idempotency-key lookup.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileIdempotencyLookupResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub matches: Vec<AppFileIdempotencyMatch>,
}

/// One file item submitted to [`CustdClient::bulk_import_files`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BulkImportItem {
    pub idempotency_key: String,
    pub bytes: Vec<u8>,
    pub profile: Option<String>,
    pub filename: Option<String>,
    pub declared_content_type: Option<String>,
    pub content_sha256: Option<String>,
}

/// Concurrency settings for [`CustdClient::bulk_import_files`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BulkImportOptions {
    /// Maximum concurrent uploads (defaults to [`BULK_IMPORT_DEFAULT_CONCURRENCY`]).
    pub concurrency: usize,
}

impl Default for BulkImportOptions {
    fn default() -> Self {
        Self {
            concurrency: BULK_IMPORT_DEFAULT_CONCURRENCY,
        }
    }
}

/// One item that failed to upload during [`CustdClient::bulk_import_files`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BulkImportFailure {
    pub idempotency_key: String,
    pub error: String,
}

/// Outcome summary returned by [`CustdClient::bulk_import_files`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BulkImportResult {
    pub total: usize,
    pub skipped: Vec<AppFileIdempotencyMatch>,
    pub uploaded: Vec<AppFileRecord>,
    pub failed: Vec<BulkImportFailure>,
}

/// S3 connection coordinates for a client-facing bucket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BucketConnection {
    pub endpoint: String,
    pub bucket: String,
    pub region: String,
    pub path_style: bool,
}

/// Observed storage usage for a client-facing S3 bucket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BucketUsage {
    pub observed_bytes: Option<i64>,
    pub observed_object_count: Option<i64>,
    pub observed_at: Option<String>,
    pub stale: bool,
}

/// Declared and applied versioning state for a client-facing S3 bucket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BucketVersioning {
    pub mode: String,
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub applied_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub applied_mode: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub applied_retention_days: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub noncurrent_retention_days: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// Request creating a client-facing S3 bucket for an environment.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateEnvironmentBucketRequest {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub maximum_bytes: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub encryption: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub versioning: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub noncurrent_retention_days: Option<i64>,
}

/// Client-facing S3 bucket metadata and latest Hosting state.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentBucket {
    pub bucket_id: String,
    pub company_id: String,
    pub project_id: String,
    pub environment_id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bucket_name: Option<String>,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_message: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub maximum_bytes: Option<i64>,
    pub encryption: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub access_key_hint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub connection: Option<BucketConnection>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub usage: Option<BucketUsage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub versioning: Option<BucketVersioning>,
    pub created_by_subject: String,
    pub created_at: String,
    pub updated_at: String,
}

/// Client-facing S3 buckets registered for an environment.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentBucketList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub buckets: Vec<EnvironmentBucket>,
}

/// Request updating versioning mode and optional retention policy on a client bucket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateEnvironmentBucketVersioningRequest {
    pub versioning: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub noncurrent_retention_days: Option<i64>,
}

/// Optional filters and pagination markers for listing bucket object versions.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct EnvironmentBucketVersionQuery {
    pub prefix: Option<String>,
    pub key_marker: Option<String>,
    pub version_id_marker: Option<String>,
    pub limit: Option<i64>,
}

/// One object version or delete marker in a client S3 bucket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentBucketObjectVersion {
    pub key: String,
    pub version_id: String,
    pub is_latest: bool,
    pub is_delete_marker: bool,
    pub size: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub etag: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_modified: Option<String>,
}

/// Page of object versions in a client S3 bucket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentBucketObjectVersionPage {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub versions: Vec<EnvironmentBucketObjectVersion>,
    pub truncated: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_key_marker: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_version_id_marker: Option<String>,
}

/// Request restoring a historical object version as current. `confirm` must be true.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreEnvironmentBucketObjectRequest {
    pub key: String,
    pub version_id: String,
    pub confirm: bool,
}

/// Receipt describing a restored bucket object version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentBucketObjectRestore {
    pub key: String,
    pub source_version_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub restored_version_id: Option<String>,
    pub restored_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub etag: Option<String>,
}

/// Summary metadata of an issued bucket access key credential (never contains the secret).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentBucketCredentialSummary {
    pub uuid: String,
    pub access_key_hint: String,
    pub state: String,
    pub created_at: String,
    pub activated_at: Option<String>,
    pub revoked_at: Option<String>,
}

/// Access credentials issued for a client-facing S3 bucket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentBucketCredentialList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub credentials: Vec<EnvironmentBucketCredentialSummary>,
}

/// Newly issued bucket access key pair returned once at creation time.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IssuedEnvironmentBucketCredential {
    pub credential_id: String,
    pub access_key_id: String,
    pub secret_access_key: String,
    pub access_key_hint: String,
    pub state: String,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub connection: Option<BucketConnection>,
}

impl fmt::Debug for IssuedEnvironmentBucketCredential {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("IssuedEnvironmentBucketCredential")
            .field("credential_id", &self.credential_id)
            .field("access_key_id", &self.access_key_id)
            .field("secret_access_key", &"<redacted>")
            .field("access_key_hint", &self.access_key_hint)
            .field("state", &self.state)
            .field("created_at", &self.created_at)
            .field("connection", &self.connection)
            .finish()
    }
}

fn download_from_response(response: HttpResponse) -> AppFileDownload {
    let content_type = response
        .header("content-type")
        .unwrap_or(OCTET_STREAM)
        .to_owned();
    let content_disposition = response.header("content-disposition").map(str::to_owned);
    AppFileDownload {
        content_type,
        content_disposition,
        bytes: response.body,
    }
}

impl CustdClient {
    /// Uploads raw bytes as a private file for an organisation. Supports optional
    /// `Idempotency-Key` and `X-Content-SHA256` headers.
    pub fn upload_file(
        &self,
        org_id: &str,
        content: &[u8],
        options: &AppFileUploadOptions<'_>,
    ) -> Result<AppFileRecord> {
        let path = api_path(
            format!(
                "/api/v1/files/organisations/{}/files",
                percent_encode(org_id)
            ),
            &[
                ("profile", options.profile.map(str::to_owned)),
                ("filename", options.filename.map(str::to_owned)),
                (
                    "declaredContentType",
                    options.declared_content_type.map(str::to_owned),
                ),
            ],
            None,
        );
        let mut headers = Vec::new();
        if let Some(key) = options.idempotency_key.filter(|k| !k.is_empty()) {
            headers.push((IDEMPOTENCY_KEY, key));
        }
        if let Some(sha) = options.content_sha256.filter(|s| !s.is_empty()) {
            headers.push((CONTENT_SHA256_HEADER, sha));
        }
        let response = self.send_bytes_with_headers(
            Method::Post,
            &path,
            &headers,
            Some((OCTET_STREAM, content.to_vec())),
        )?;
        decode(&response.body)
    }

    /// Replaces an existing private file's content, creating a new current version.
    pub fn replace_file_content(
        &self,
        org_id: &str,
        file_id: &str,
        content: &[u8],
        options: &AppFileReplaceOptions<'_>,
    ) -> Result<AppFileRecord> {
        let path = api_path(
            format!(
                "/api/v1/files/organisations/{}/files/{}/content",
                percent_encode(org_id),
                percent_encode(file_id)
            ),
            &[
                ("filename", options.filename.map(str::to_owned)),
                (
                    "declaredContentType",
                    options.declared_content_type.map(str::to_owned),
                ),
            ],
            None,
        );
        let mut headers = Vec::new();
        if let Some(sha) = options.content_sha256.filter(|s| !s.is_empty()) {
            headers.push((CONTENT_SHA256_HEADER, sha));
        }
        let response = self.send_bytes_with_headers(
            Method::Put,
            &path,
            &headers,
            Some((OCTET_STREAM, content.to_vec())),
        )?;
        decode(&response.body)
    }

    /// Lists active private files for an organisation.
    pub fn list_files(&self, org_id: &str, query: &AppFileListQuery) -> Result<AppFileList> {
        let path = api_path(
            format!(
                "/api/v1/files/organisations/{}/files",
                percent_encode(org_id)
            ),
            &[
                ("profile", query.profile.clone()),
                ("limit", query.limit.map(|n| n.to_string())),
                ("offset", query.offset.map(|n| n.to_string())),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Reads metadata for one private file in an organisation.
    pub fn get_file(&self, org_id: &str, file_id: &str) -> Result<AppFileRecord> {
        let path = format!(
            "/api/v1/files/organisations/{}/files/{}",
            percent_encode(org_id),
            percent_encode(file_id)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Mints a short-lived signed download grant for one private file.
    pub fn create_download_grant(
        &self,
        org_id: &str,
        file_id: &str,
        request: &AppFileGrantRequest,
    ) -> Result<AppFileGrant> {
        let path = format!(
            "/api/v1/files/organisations/{}/files/{}/grants",
            percent_encode(org_id),
            percent_encode(file_id)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Downloads a private file using a signed grant token.
    pub fn download_file(
        &self,
        grant_token: &str,
        query: &AppFileDownloadQuery,
    ) -> Result<AppFileDownload> {
        let path = api_path(
            format!("/api/v1/files/downloads/{}", percent_encode(grant_token)),
            &[
                ("organisationId", query.organisation_id.clone()),
                ("environmentId", query.environment_id.clone()),
            ],
            None,
        );
        Ok(download_from_response(self.send_bytes(
            Method::Get,
            &path,
            None,
        )?))
    }

    /// Deletes a private file in an organisation.
    pub fn delete_file(&self, org_id: &str, file_id: &str) -> Result<()> {
        let path = format!(
            "/api/v1/files/organisations/{}/files/{}",
            percent_encode(org_id),
            percent_encode(file_id)
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Reads storage usage, active quotas, and package ceilings for an organisation.
    pub fn get_file_usage(&self, org_id: &str) -> Result<AppFileUsage> {
        let path = format!(
            "/api/v1/files/organisations/{}/usage",
            percent_encode(org_id)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Updates an organisation's byte and file-count quota within package bounds.
    pub fn set_file_quota(
        &self,
        org_id: &str,
        request: &AppFileQuotaRequest,
    ) -> Result<AppFileUsage> {
        let path = format!(
            "/api/v1/files/organisations/{}/quota",
            percent_encode(org_id)
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Exports all active organisation files as a deterministic tar.gz archive.
    pub fn export_organisation_files(&self, org_id: &str) -> Result<AppFileDownload> {
        let path = format!(
            "/api/v1/files/organisations/{}/export",
            percent_encode(org_id)
        );
        Ok(download_from_response(self.send_bytes(
            Method::Get,
            &path,
            None,
        )?))
    }

    /// Looks up active files matching the provided idempotency keys (max 500 per call).
    pub fn lookup_idempotency_keys(
        &self,
        org_id: &str,
        keys: &[String],
    ) -> Result<AppFileIdempotencyLookupResponse> {
        let path = format!(
            "/api/v1/files/organisations/{}/files/lookup-idempotency",
            percent_encode(org_id)
        );
        let body = AppFileIdempotencyLookupRequest {
            keys: keys.to_vec(),
        };
        self.call(Method::Post, &path, Some(&body))
    }

    /// Resumable bulk file uploader. Chunks [`CustdClient::lookup_idempotency_keys`] at
    /// [`BULK_IMPORT_MAX_LOOKUP_KEYS`] (500), skips already-present keys, and uploads remaining
    /// items with bounded concurrency (default [`BULK_IMPORT_DEFAULT_CONCURRENCY`] = 4).
    pub fn bulk_import_files(
        &self,
        org_id: &str,
        items: &[BulkImportItem],
        options: &BulkImportOptions,
    ) -> Result<BulkImportResult> {
        let mut unique_keys = Vec::new();
        let mut seen = BTreeSet::new();
        for item in items {
            if !item.idempotency_key.is_empty() && seen.insert(item.idempotency_key.as_str()) {
                unique_keys.push(item.idempotency_key.clone());
            }
        }

        let mut existing: BTreeMap<String, AppFileIdempotencyMatch> = BTreeMap::new();
        for chunk in unique_keys.chunks(BULK_IMPORT_MAX_LOOKUP_KEYS) {
            let response = self.lookup_idempotency_keys(org_id, chunk)?;
            for matched in response.matches {
                existing.insert(matched.idempotency_key.clone(), matched);
            }
        }

        let mut skipped = Vec::new();
        let mut pending = Vec::new();
        for item in items {
            if let Some(matched) = existing.get(&item.idempotency_key) {
                skipped.push(matched.clone());
            } else {
                pending.push(item);
            }
        }

        let worker_count = options.concurrency.max(1).min(pending.len().max(1));
        let queue = Mutex::new(pending.into_iter().enumerate());
        let outcomes: Mutex<Vec<(usize, std::result::Result<AppFileRecord, BulkImportFailure>)>> =
            Mutex::new(Vec::new());

        std::thread::scope(|scope| {
            for _ in 0..worker_count {
                scope.spawn(|| {
                    loop {
                        let next = queue.lock().unwrap_or_else(|e| e.into_inner()).next();
                        let Some((index, item)) = next else {
                            break;
                        };
                        let upload_opts = AppFileUploadOptions {
                            profile: item.profile.as_deref(),
                            filename: item.filename.as_deref(),
                            declared_content_type: item.declared_content_type.as_deref(),
                            idempotency_key: (!item.idempotency_key.is_empty())
                                .then_some(item.idempotency_key.as_str()),
                            content_sha256: item.content_sha256.as_deref(),
                        };
                        let outcome = self.upload_file(org_id, &item.bytes, &upload_opts).map_err(
                            |err: Error| BulkImportFailure {
                                idempotency_key: item.idempotency_key.clone(),
                                error: err.to_string(),
                            },
                        );
                        outcomes
                            .lock()
                            .unwrap_or_else(|e| e.into_inner())
                            .push((index, outcome));
                    }
                });
            }
        });

        let mut finished = outcomes.into_inner().unwrap_or_else(|e| e.into_inner());
        finished.sort_by_key(|(index, _)| *index);

        let mut uploaded = Vec::new();
        let mut failed = Vec::new();
        for (_, outcome) in finished {
            match outcome {
                Ok(record) => uploaded.push(record),
                Err(failure) => failed.push(failure),
            }
        }

        Ok(BulkImportResult {
            total: items.len(),
            skipped,
            uploaded,
            failed,
        })
    }

    /// Creates a client-facing S3 bucket in an environment.
    pub fn create_bucket(
        &self,
        env_id: &str,
        request: &CreateEnvironmentBucketRequest,
    ) -> Result<EnvironmentBucket> {
        let path = format!(
            "/api/v1/files/environments/{}/buckets",
            percent_encode(env_id)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Lists client-facing S3 buckets for an environment.
    pub fn list_buckets(&self, env_id: &str) -> Result<EnvironmentBucketList> {
        let path = format!(
            "/api/v1/files/environments/{}/buckets",
            percent_encode(env_id)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Reads one client-facing S3 bucket in an environment.
    pub fn get_bucket(&self, env_id: &str, bucket_id: &str) -> Result<EnvironmentBucket> {
        let path = format!(
            "/api/v1/files/environments/{}/buckets/{}",
            percent_encode(env_id),
            percent_encode(bucket_id)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Retires a client-facing S3 bucket in an environment.
    pub fn delete_bucket(&self, env_id: &str, bucket_id: &str) -> Result<()> {
        let path = format!(
            "/api/v1/files/environments/{}/buckets/{}",
            percent_encode(env_id),
            percent_encode(bucket_id)
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Updates versioning mode and noncurrent retention days on a client bucket.
    pub fn update_bucket_versioning(
        &self,
        env_id: &str,
        bucket_id: &str,
        request: &UpdateEnvironmentBucketVersioningRequest,
    ) -> Result<EnvironmentBucket> {
        let path = format!(
            "/api/v1/files/environments/{}/buckets/{}/versioning",
            percent_encode(env_id),
            percent_encode(bucket_id)
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Lists historical object versions in a client S3 bucket.
    pub fn list_bucket_versions(
        &self,
        env_id: &str,
        bucket_id: &str,
        query: &EnvironmentBucketVersionQuery,
    ) -> Result<EnvironmentBucketObjectVersionPage> {
        let path = api_path(
            format!(
                "/api/v1/files/environments/{}/buckets/{}/versions",
                percent_encode(env_id),
                percent_encode(bucket_id)
            ),
            &[
                ("prefix", query.prefix.clone()),
                ("keyMarker", query.key_marker.clone()),
                ("versionIdMarker", query.version_id_marker.clone()),
                ("limit", query.limit.map(|n| n.to_string())),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Restores a historical object version as current in a client S3 bucket.
    pub fn restore_bucket_object(
        &self,
        env_id: &str,
        bucket_id: &str,
        request: &RestoreEnvironmentBucketObjectRequest,
    ) -> Result<EnvironmentBucketObjectRestore> {
        let path = format!(
            "/api/v1/files/environments/{}/buckets/{}/restore",
            percent_encode(env_id),
            percent_encode(bucket_id)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Lists access key credentials issued for a client S3 bucket.
    pub fn list_bucket_credentials(
        &self,
        env_id: &str,
        bucket_id: &str,
    ) -> Result<EnvironmentBucketCredentialList> {
        let path = format!(
            "/api/v1/files/environments/{}/buckets/{}/credentials",
            percent_encode(env_id),
            percent_encode(bucket_id)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Issues a new access key credential for a client S3 bucket. The secret is returned once.
    pub fn issue_bucket_credential(
        &self,
        env_id: &str,
        bucket_id: &str,
    ) -> Result<IssuedEnvironmentBucketCredential> {
        let path = format!(
            "/api/v1/files/environments/{}/buckets/{}/credentials",
            percent_encode(env_id),
            percent_encode(bucket_id)
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Revokes an access key credential on a client S3 bucket.
    pub fn revoke_bucket_credential(
        &self,
        env_id: &str,
        bucket_id: &str,
        credential_id: &str,
    ) -> Result<()> {
        let path = format!(
            "/api/v1/files/environments/{}/buckets/{}/credentials/{}",
            percent_encode(env_id),
            percent_encode(bucket_id),
            percent_encode(credential_id)
        );
        self.call(Method::Delete, &path, NO_BODY)
    }
}
