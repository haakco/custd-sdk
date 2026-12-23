//! Private organisation files, signed download grants, package-bounded quotas, resumable bulk
//! imports, and client-facing S3 buckets (`/api/v1/files/...`).

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use crate::api_path::{api_path, path_value};
use crate::client::{CustdClient, IDEMPOTENCY_KEY, decode};
use crate::transport::{HttpResponse, Method};
use crate::{AppFileIdempotencyMatch, AppFileRecord, Error, Result};

/// Maximum number of idempotency keys sent in a single `lookup_idempotency_keys` request.
pub const BULK_IMPORT_MAX_LOOKUP_KEYS: usize = 500;

/// Default bounded worker count used by [`CustdClient::bulk_import_files`].
pub const BULK_IMPORT_DEFAULT_CONCURRENCY: usize = 4;

const CONTENT_SHA256_HEADER: &str = "X-Content-SHA256";
const OCTET_STREAM: &str = "application/octet-stream";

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

/// Request body for batch idempotency-key lookup.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFileIdempotencyLookupRequest {
    pub keys: Vec<String>,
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
            format!("/api/v1/files/organisations/{}/files", path_value(org_id)?),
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
                path_value(org_id)?,
                path_value(file_id)?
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

    /// Downloads a private file using a signed grant token.
    pub fn download_file(
        &self,
        grant_token: &str,
        query: &AppFileDownloadQuery,
    ) -> Result<AppFileDownload> {
        let path = api_path(
            format!("/api/v1/files/downloads/{}", path_value(grant_token)?),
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

    /// Exports all active organisation files as a deterministic tar.gz archive.
    pub fn export_organisation_files(&self, org_id: &str) -> Result<AppFileDownload> {
        let path = format!("/api/v1/files/organisations/{}/export", path_value(org_id)?);
        Ok(download_from_response(self.send_bytes(
            Method::Get,
            &path,
            None,
        )?))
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
}
