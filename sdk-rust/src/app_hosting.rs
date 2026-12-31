//! The project environment an app-hosting call is about, and the problem codes of those calls.

use crate::api_path::path_value;
use crate::client::{CustdClient, decode};
use crate::transport::Method;
use crate::{AppHostingSiteCopyImport, Error, Result};

const IMPORT_FILE_BOUNDARY: &str = "custd-sdk-import-file-7c2f91b4a08e6d53";

/// A removal whose confirmation does not name the project environment it removes; nothing was removed.
pub const APP_HOSTING_REMOVAL_NOT_CONFIRMED_CODE: &str = "removal_not_confirmed";
/// A first declaration past the company's environment limit.
pub const APP_HOSTING_ENVIRONMENT_LIMIT_REACHED_CODE: &str = "environment_limit_reached";
/// An environment limit outside 0 to 100.
pub const APP_HOSTING_INVALID_LIMIT_CODE: &str = "invalid_limit";
/// An export of an app that has no database.
pub const APP_HOSTING_NO_DATABASE_CODE: &str = "no_database";
/// Hosting refused an export or download, in its own words.
pub const APP_HOSTING_DATABASE_EXPORT_REFUSED_CODE: &str = "database_export_refused";
/// A download of an export the app does not have.
pub const APP_HOSTING_DATABASE_EXPORT_NOT_FOUND_CODE: &str = "database_export_not_found";
/// A log-history window longer than six hours.
pub const APP_HOSTING_LOG_HISTORY_RANGE_TOO_LONG_CODE: &str = "log_history_range_too_long";
/// A log-history window older than 30 days.
pub const APP_HOSTING_LOG_HISTORY_TOO_OLD_CODE: &str = "log_history_too_old";
/// Malformed start, end or limit parameters on a log-history request.
pub const APP_HOSTING_INVALID_LOG_HISTORY_RANGE_CODE: &str = "invalid_log_history_range";
/// A usage range the API does not offer.
pub const APP_HOSTING_INVALID_USAGE_RANGE_CODE: &str = "invalid_usage_range";
/// A live usage speed the API does not offer.
pub const APP_HOSTING_INVALID_USAGE_SPEED_CODE: &str = "invalid_usage_speed";
/// A database restore without `confirm: true`.
pub const APP_HOSTING_DATABASE_RESTORE_NOT_CONFIRMED_CODE: &str = "database_restore_not_confirmed";
/// Hosting refused a database restore, in its own words.
pub const APP_HOSTING_DATABASE_RESTORE_REFUSED_CODE: &str = "database_restore_refused";
/// A read of a database restore the app does not have.
pub const APP_HOSTING_DATABASE_RESTORE_NOT_FOUND_CODE: &str = "database_restore_not_found";
/// The app's environment has not been created yet.
pub const APP_HOSTING_NOT_PROVISIONED_CODE: &str = "not_provisioned";
/// A malformed scheduled job key.
pub const APP_HOSTING_INVALID_SCHEDULE_KEY_CODE: &str = "invalid_schedule_key";
/// A malformed scheduled job run name.
pub const APP_HOSTING_INVALID_SCHEDULE_RUN_CODE: &str = "invalid_schedule_run";
/// An active conflicting run prevents queuing an immediate schedule run.
pub const APP_HOSTING_HOSTING_CONFLICT_CODE: &str = "hosting_conflict";
/// The environment is not configured with per-organisation PostgreSQL databases.
pub const APP_HOSTING_NOT_PER_ORG_DATABASE_CODE: &str = "not_per_org_database";
/// One organisation's dedicated database is not ready to serve application traffic.
pub const APP_HOSTING_ORG_DB_NOT_READY_CODE: &str = "org_db_not_ready";
/// A destructive database restore or retirement requires confirm=true.
pub const APP_HOSTING_CONFIRM_REQUIRED_CODE: &str = "confirm_required";
/// The project environment has no declared bucket.
pub const APP_HOSTING_BUCKET_NOT_DECLARED_CODE: &str = "bucket_not_declared";
/// A bucket object restore without `confirm: true`.
pub const APP_HOSTING_BUCKET_RESTORE_NOT_CONFIRMED_CODE: &str = "bucket_restore_not_confirmed";
/// A bucket object restore missing key or versionId.
pub const APP_HOSTING_INVALID_BUCKET_RESTORE_REQUEST_CODE: &str = "invalid_bucket_restore_request";
/// The named object or version was not found in the bucket.
pub const APP_HOSTING_BUCKET_OBJECT_NOT_FOUND_CODE: &str = "bucket_object_not_found";
/// Malformed prefix, marker or limit parameters on a bucket version listing.
pub const APP_HOSTING_INVALID_BUCKET_VERSION_QUERY_CODE: &str = "invalid_bucket_version_query";
/// Hosting refused a bucket object operation, in its own words.
pub const APP_HOSTING_BUCKET_OPERATION_REFUSED_CODE: &str = "bucket_operation_refused";

/// One company's project environment.
#[derive(Debug, Clone, Default)]
pub struct AppHostingEnvironment {
    pub company_slug: String,
    pub project_environment_uuid: String,
}

impl CustdClient {
    /// Uploads one backup file for an open temporary site copy import as a multipart form with a
    /// single `file` part.
    pub fn upload_app_hosting_site_copy_import_file(
        &self,
        env: &AppHostingEnvironment,
        site_copy_uuid: &str,
        import_uuid: &str,
        filename: &str,
        bytes: &[u8],
    ) -> Result<AppHostingSiteCopyImport> {
        if filename.is_empty() || filename.chars().any(|c| matches!(c, '"' | '\r' | '\n')) {
            return Err(Error::InvalidInput(
                "import filename must be non-empty and contain no quotes or line breaks".to_owned(),
            ));
        }
        let boundary = IMPORT_FILE_BOUNDARY.as_bytes();
        if bytes
            .windows(boundary.len())
            .any(|window| window == boundary)
        {
            return Err(Error::InvalidInput(
                "the file contains the multipart boundary".to_owned(),
            ));
        }
        let path = format!(
            "/api/v1/app-hosting/companies/{}/environments/{}/site-copies/{}/imports/{}/files",
            path_value(&env.company_slug)?,
            path_value(&env.project_environment_uuid)?,
            path_value(site_copy_uuid)?,
            path_value(import_uuid)?,
        );
        let content_type = format!("multipart/form-data; boundary={IMPORT_FILE_BOUNDARY}");
        let mut form = format!(
            "--{IMPORT_FILE_BOUNDARY}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\nContent-Type: application/octet-stream\r\n\r\n"
        )
        .into_bytes();
        form.extend_from_slice(bytes);
        form.extend_from_slice(format!("\r\n--{IMPORT_FILE_BOUNDARY}--\r\n").as_bytes());
        let response =
            self.send_bytes_with_headers(Method::Post, &path, &[], Some((&content_type, form)))?;
        decode(&response.body)
    }
}
