//! A project environment's server-side app: its declaration (an app server built from a GitHub
//! repository, with an optional PostgreSQL database and private bucket), deploys, removal,
//! read-back, and the Custd GitHub App connection. Served by Custd's app-delivery service.
use serde::{Deserialize, Serialize};

use crate::api_path::NO_BODY;
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};
use crate::{Error, Result};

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

/// One managed NVMe-backed persistent storage volume mounted into the app container.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingStorageVolume {
    pub key: String,
    pub mount_path: String,
    pub size_mib: i64,
}

/// One company's project environment.
#[derive(Debug, Clone, Default)]
pub struct AppHostingEnvironment {
    pub company_slug: String,
    pub project_environment_uuid: String,
}

/// What the environment's server-side app needs. A `None` database or bucket is not provisioned.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDeclaration {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub database: Option<AppHostingDatabase>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bucket: Option<AppHostingBucket>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub storage: Vec<AppHostingStorageVolume>,
    pub server: AppHostingServer,
}

/// The app server. `repository_selection_uuid` comes from `select_app_hosting_repository`.
/// `build_command` builds the server in `source_root`; a compiled runtime's build must write the
/// executable `run_command` names. `run_command` starts the server, run in `source_root`, the
/// repository directory the build runs in (`None` for its root). `system_packages` are up to 16
/// unique operating system package names the build installs. `secrets` name values written with
/// `set_app_hosting_secret`; the server starts once every one has a value. DATABASE_URL, the S3_*
/// names and CUSTD_* names are reserved and may not appear in `env` or `secrets`.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingServer {
    pub repository_selection_uuid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_root: Option<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub source_exclude: Vec<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub build_command: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub run_command: Vec<String>,
    /// One of dotnet, go, laravel, node, python, ruby or rust.
    pub runtime: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub runtime_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub package_size: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extra_storage_gib: Option<i64>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub system_packages: Vec<String>,
    pub health_path: String,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub env: Vec<AppHostingEnvVar>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub secrets: Vec<AppHostingSecretEnv>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub schedules: Vec<AppHostingSchedule>,
    pub resources: AppHostingServerResources,
    pub port: i64,
    /// Up to 16 path prefixes on the app's own domain proxied to the server, such as "/api/" for
    /// SPA + API or "/" for full SSR. Empty means "/api/" with a static release, "/" without one.
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub routes: Vec<String>,
}

/// Named recurring job run from the app's release bundle with the server's environment.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingSchedule {
    pub key: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub command: Vec<String>,
    pub cron: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timezone: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timeout_seconds: Option<i64>,
}

/// CPU and memory requests and limits. A zero or absent limit means none.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingServerResources {
    pub cpu_request_millicores: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cpu_limit_millicores: Option<i64>,
    pub memory_request_mib: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub memory_limit_mib: Option<i64>,
}

/// One secret environment value, by name only. Its value is written with `set_app_hosting_secret`.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingSecretEnv {
    pub name: String,
}

/// One declared secret's value. It is written once and never returned.
#[derive(Serialize)]
struct AppHostingSecretValue<'a> {
    value: &'a str,
}

/// One public (non-secret) environment value.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingEnvVar {
    pub name: String,
    pub value: String,
}

/// The app's PostgreSQL database. `migration_command` runs once per release before it serves.
/// `storage_gib` is the database server's data disk in whole GiB (1-1024); `None` omits it and the
/// server uses its default of 2.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDatabase {
    pub engine: String,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub extensions: Vec<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub migration_command: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub per_organisation: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub storage_gib: Option<i64>,
}

/// One organisation's dedicated PostgreSQL database in a 1B-b app.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingOrgDatabase {
    pub company_uuid: String,
    pub project_environment_uuid: String,
    pub organisation_uuid: String,
    pub database_key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hosting_database_uuid: Option<String>,
    pub state: String,
    pub ready_for_traffic: bool,
    #[serde(default)]
    pub current_release: String,
    #[serde(default)]
    pub target_release: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_migration_run_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_migration_exit_code: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failure_reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retired_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub drop_after: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// Every per-organisation database in one project environment.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingOrgDatabaseList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub org_databases: Vec<AppHostingOrgDatabase>,
}

/// One organisation's target state inside a fleet migration.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingFleetMigrationTarget {
    pub migration_uuid: String,
    pub organisation_uuid: String,
    pub database_key: String,
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hosting_run_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub exit_code: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failure_reason: Option<String>,
    pub updated_at: String,
}

/// Tracked release migration executed across active organisation databases.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingFleetMigration {
    pub migration_uuid: String,
    pub company_uuid: String,
    pub project_environment_uuid: String,
    pub release_version: String,
    pub state: String,
    pub total_count: i64,
    pub completed_count: i64,
    pub failed_count: i64,
    pub started_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
    pub updated_at: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub targets: Vec<AppHostingFleetMigrationTarget>,
}

/// The retained database backups that can be prepared as a restorable export, and the state of that
/// catalogue.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingBackupSourceList {
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failure_reason: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub sources: Vec<AppHostingBackupSource>,
}

/// One retained database backup.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingBackupSource {
    pub id: String,
    pub label: String,
    pub format: String,
    pub scope_label: String,
    pub restore_tool: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub captured_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<String>,
}

/// Request to restore one organisation's database from PITR. `confirm` must be true.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingOrgDatabaseRestoreRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recovery_target_time: Option<String>,
    pub confirm: bool,
}

/// Hosting scoped PITR restore receipt for one organisation database.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingScopedDatabaseRestore {
    pub uuid: String,
    pub database_uuid: String,
    pub status: String,
    pub phase: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failure_reason: Option<String>,
    pub requested_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
}

/// Request to retire one organisation database with retention days. `confirm` must be true.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingOrgDatabaseRetireRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retain_days: Option<i64>,
    pub confirm: bool,
}

/// The environment's private bucket, sized in GiB, with optional object versioning and retention.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingBucket {
    pub package_gib: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub versioning: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub noncurrent_retention_days: Option<i64>,
}

/// The recorded declaration revision.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDeclarationResponse {
    pub declaration: AppHostingDeclaration,
    pub revision: i64,
}

/// The app's one state (provisioning, applying, ready, failed, removing or removed) with its
/// reason, and what is declared, applied and deployed.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingStatus {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_attempt_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub observed_at: Option<String>,
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason_code: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason_detail: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_commit_sha: Option<String>,
    /// The removal's receipt, once Hosting has accepted it; `None` before then.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub removal: Option<AppHostingRemovalReceipt>,
    pub declared_revision: i64,
    pub applied_revision: i64,
    pub attempts: i64,
    pub deploy_pending: bool,
    pub removal_requested: bool,
    pub running: bool,
}

/// What a removal's caller keeps: a reference to quote, when deleting the environment was
/// approved, and until when backups can still restore the data. After `data_recoverable_until`
/// nothing of the app's data remains.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingRemovalReceipt {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deletion_approved_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub data_recoverable_until: Option<String>,
    pub reference: String,
}

/// A platform operator's new environment limit for a company, 0 to 100.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingEnvironmentLimitRequest {
    pub limit: i64,
}

/// Extra NVMe storage block sizing rules advertised for server packages.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingExtraStorage {
    pub block_gb: i64,
    pub max_gib: i64,
    pub step_gib: i64,
}

/// One advertised server package size and its resource/storage allocations.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingPackage {
    pub size: String,
    pub cpu_millicores: i64,
    pub memory_mib: i64,
    pub storage_gib: i64,
    pub app_files_floor_gib: i64,
}

/// How many server-side app environments the company may hold and holds. Only a platform
/// operator sees `hosting_pool`, or `hosting_pool_detail` when it could not be read.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingEnvironmentLimit {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extra_storage: Option<AppHostingExtraStorage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hosting_pool: Option<AppHostingPool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hosting_pool_detail: Option<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub packages: Vec<AppHostingPackage>,
    pub limit: i64,
    pub used: i64,
}

/// Custd's Hosting capacity in units and what is left after every live environment's slice.
/// Each is `None` when Hosting records no pool.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingPool {
    #[serde(default)]
    pub units: Option<i64>,
    #[serde(default)]
    pub total: Option<AppHostingPoolBudget>,
    #[serde(default)]
    pub remaining: Option<AppHostingPoolBudget>,
}

/// One pool budget. A remaining dimension is negative when more is held than the recorded pool.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingPoolBudget {
    pub cpu_request_millicores: i64,
    pub memory_request_mib: i64,
    pub storage_limit_mib: i64,
}

/// Selects what to export; the default is the live database.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDatabaseExportRequest {
    /// The `id` of one [`AppHostingBackupSource`].
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_id: Option<String>,
}

/// One export of the app's database: a dump the owner downloads before `expires_at`. `id` is
/// what a download names.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDatabaseExport {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requested_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub captured_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size_bytes: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failure_reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_label: Option<String>,
    pub id: String,
    pub status: String,
    pub format: String,
    pub restore_tool: String,
    pub downloadable: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub restorable: Option<bool>,
}

/// The app's exports, newest first.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDatabaseExportList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub exports: Vec<AppHostingDatabaseExport>,
}

/// A short-lived link to one export file. The link hands over every row of the database: keep
/// it out of logs.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDatabaseExportDownload {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<String>,
    pub url: String,
    pub file_name: String,
    pub restore_tool: String,
}

/// The app's recent container output. `readable` is false, with `detail`, when it cannot be read yet.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingLogs {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(deserialize_with = "null_as_empty")]
    pub entries: Vec<AppHostingLogEntry>,
    pub readable: bool,
}

/// One container's recent lines.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingLogEntry {
    pub container: String,
    #[serde(deserialize_with = "null_as_empty")]
    pub lines: Vec<String>,
}

/// The environment's database and bucket, without credentials.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingResourceStatus {
    #[serde(deserialize_with = "null_as_empty")]
    pub databases: Vec<AppHostingDatabaseStatus>,
    #[serde(deserialize_with = "null_as_empty")]
    pub buckets: Vec<AppHostingBucketStatus>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDatabaseBackup {
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_success_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDatabaseStatus {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub backup: Option<AppHostingDatabaseBackup>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retirement_failure: Option<String>,
    pub name: String,
    pub engine: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retirement_status: Option<String>,
    #[serde(deserialize_with = "null_as_empty")]
    pub extensions: Vec<String>,
}

/// Window and entry cap for retained server container log history.
#[derive(Debug, Clone, Default)]
pub struct AppHostingLogHistoryQuery {
    pub start: Option<String>,
    pub end: Option<String>,
    pub limit: Option<i64>,
}

/// Retained server container output for one window.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingLogHistory {
    pub start: String,
    pub end: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub entries: Vec<AppHostingLogEntry>,
    pub excluded_entries: i64,
    pub readable: bool,
    pub truncated: bool,
}

/// Request to overwrite the app's live database from one finished export.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDatabaseRestoreRequest {
    pub export_id: String,
    pub confirm: bool,
}

/// Status and phase of one database restore operation.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDatabaseRestore {
    pub id: String,
    pub status: String,
    pub phase: String,
    pub is_open: bool,
    pub holds_writers: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requested_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failure: Option<String>,
}

/// Current state of one declared scheduled job.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingScheduleJob {
    pub key: String,
    pub name: String,
    pub schedule: String,
    pub timezone: String,
    pub concurrency_policy: String,
    pub active_runs: i64,
    pub suspended: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_scheduled_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_succeeded_at: Option<String>,
}

/// One recent scheduled or manual job run.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingScheduleRun {
    pub name: String,
    pub kind: String,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub command: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration_seconds: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub finished_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub observed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub process_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub release: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retry_of: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub revision: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scheduled_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<String>,
}

/// Declared scheduled jobs and recent runs. `source` is `cluster` or `unavailable`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingScheduleJobs {
    pub source: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub jobs: Vec<AppHostingScheduleJob>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub runs: Vec<AppHostingScheduleRun>,
}

/// Container output of one scheduled job run.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingScheduleRunLog {
    pub source: String,
    pub output: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

/// Accepted immediate schedule run token and run name.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingScheduleRunAccepted {
    pub schedule_key: String,
    pub run_token: String,
    pub run_name: String,
    pub message: String,
}

/// One bucket's declared and applied object versioning state.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingBucketVersioningStatus {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub applied_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub noncurrent_retention_days: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub applied_retention_days: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub applied_mode: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    pub mode: String,
    pub state: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingBucketStatus {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub used_bytes: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub versioning: Option<AppHostingBucketVersioningStatus>,
    pub name: String,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_message: Option<String>,
    pub capacity_bytes: i64,
    pub usage_stale: bool,
}

/// Filter and pagination parameters for listing bucket object versions.
#[derive(Debug, Clone, Default)]
pub struct AppHostingBucketVersionQuery {
    pub prefix: Option<String>,
    pub key_marker: Option<String>,
    pub version_id_marker: Option<String>,
    pub limit: Option<i64>,
}

/// One object version (or delete marker) in the environment's bucket.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingBucketObjectVersion {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_modified: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub etag: Option<String>,
    pub key: String,
    pub version_id: String,
    pub size: i64,
    pub is_latest: bool,
    pub is_delete_marker: bool,
}

/// A page of object versions in the environment's bucket.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingBucketObjectVersionPage {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_key_marker: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_version_id_marker: Option<String>,
    #[serde(deserialize_with = "null_as_empty")]
    pub versions: Vec<AppHostingBucketObjectVersion>,
    pub truncated: bool,
}

/// Request to restore a prior version of a bucket object. `confirm` must be true.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingBucketObjectRestoreRequest {
    pub key: String,
    pub version_id: String,
    pub confirm: bool,
}

/// Result of restoring a prior bucket object version as the current object.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingBucketObjectRestore {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub restored_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub etag: Option<String>,
    pub key: String,
    pub source_version_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub restored_version_id: Option<String>,
}

/// The Custd GitHub App install URL to open in a browser, and when it expires.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubConnect {
    pub expires_at: String,
    pub install_url: String,
    /// Where someone who already installed the app authorises it instead.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub authorize_url: Option<String>,
}

/// What GitHub's redirect gave the callback page.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubCallbackRequest {
    pub state: String,
    pub code: String,
    /// Unset when GitHub redirected from an authorisation instead of an install.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub installation_id: Option<i64>,
}

/// The verified installation and the repositories the company may select.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubCallback {
    pub account_login: String,
    #[serde(deserialize_with = "null_as_empty")]
    pub repositories: Vec<AppHostingGitHubRepository>,
    pub installation_id: i64,
    /// Every installation the person can see, when they authorised instead of installing.
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub installations: Vec<AppHostingGitHubCallbackInstallation>,
}

/// One installation and the repositories the company may select from it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubCallbackInstallation {
    pub account_login: String,
    #[serde(deserialize_with = "null_as_empty")]
    pub repositories: Vec<AppHostingGitHubRepository>,
    pub installation_id: i64,
}

/// One repository the installer and the installation can both access.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubRepository {
    pub full_name: String,
    pub default_branch: String,
    pub id: i64,
    pub private: bool,
}

/// Selects one repository of a connected installation.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubRepositoryRequest {
    pub installation_id: i64,
    pub repository_id: i64,
}

/// The environment's selected repository; `status` is active, suspended or removed.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubRepositorySelection {
    pub repository_selection_uuid: String,
    pub repository_full_name: String,
    pub status: String,
    pub installation_id: i64,
    pub repository_id: i64,
}

/// The environment's selected repository; `repository` is absent until one is connected.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingSelectedRepository {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repository: Option<AppHostingGitHubRepositorySelection>,
    pub connected: bool,
}

/// One company's app hosting environments, each with its one state.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingEnvironmentList {
    #[serde(deserialize_with = "null_as_empty")]
    pub environments: Vec<AppHostingEnvironmentSummary>,
}

/// One environment's app state, as `app_hosting_status` reports it in full.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingEnvironmentSummary {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub observed_at: Option<String>,
    pub project_environment_uuid: String,
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason_code: Option<String>,
    pub declared_revision: i64,
    pub applied_revision: i64,
    pub deploy_pending: bool,
    pub removal_requested: bool,
    pub running: bool,
}

/// The company's Custd GitHub App installations and the repositories each showed it.
/// `configured` is false when Custd has no GitHub App configured.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubConnection {
    #[serde(deserialize_with = "null_as_empty")]
    pub installations: Vec<AppHostingGitHubInstallation>,
    pub configured: bool,
}

/// One installation; `status` is active, suspended or removed.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubInstallation {
    pub status: String,
    pub account_login: String,
    #[serde(deserialize_with = "null_as_empty")]
    pub repositories: Vec<AppHostingGitHubShownRepository>,
    pub installation_id: i64,
}

/// One repository GitHub showed the company when it connected.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingGitHubShownRepository {
    pub full_name: String,
    pub id: i64,
}

/// The environment's route, followed by `suffix`.
pub(crate) fn app_hosting_path(env: &AppHostingEnvironment, suffix: &str) -> Result<String> {
    let company = env.company_slug.trim();
    let environment = env.project_environment_uuid.trim();
    if company.is_empty() || environment.is_empty() {
        return Err(Error::InvalidInput(
            "app hosting needs a company slug and a project environment UUID".into(),
        ));
    }
    Ok(format!(
        "/api/v1/app-hosting/companies/{}/environments/{}{suffix}",
        percent_encode(company),
        percent_encode(environment)
    ))
}

/// The company's environment limit route.
fn app_hosting_limit_path(company_slug: &str) -> Result<String> {
    let company = company_slug.trim();
    if company.is_empty() {
        return Err(Error::InvalidInput(
            "app hosting needs a company slug".into(),
        ));
    }
    Ok(format!(
        "/api/v1/app-hosting/companies/{}/environment-limit",
        percent_encode(company)
    ))
}

impl CustdClient {
    /// Record the environment's declaration; an identical declaration returns its revision.
    pub fn declare_app_hosting(
        &self,
        env: &AppHostingEnvironment,
        declaration: &AppHostingDeclaration,
    ) -> Result<AppHostingDeclarationResponse> {
        let path = app_hosting_path(env, "/declaration")?;
        self.call(Method::Put, &path, Some(declaration))
    }

    /// Write the value of a secret the latest declaration names. The value goes to the app's secret
    /// store and no call returns it. Accepted once the app's status is secrets_required or it runs
    /// its latest declaration.
    pub fn set_app_hosting_secret(
        &self,
        env: &AppHostingEnvironment,
        name: &str,
        value: &str,
    ) -> Result<()> {
        let secret = name.trim();
        if secret.is_empty() {
            return Err(Error::InvalidInput(
                "app hosting secret needs a name".into(),
            ));
        }
        let path = app_hosting_path(env, &format!("/secrets/{}", percent_encode(secret)))?;
        self.call(Method::Put, &path, Some(&AppHostingSecretValue { value }))
    }

    /// Give the app's server a new Custd credential in its reserved CUSTD_* secrets; it is never
    /// returned. Calling it again rotates the credential.
    pub fn give_app_hosting_server_credential(&self, env: &AppHostingEnvironment) -> Result<()> {
        self.call(
            Method::Post,
            &app_hosting_path(env, "/server-credential")?,
            NO_BODY,
        )
    }

    /// Schedule a build of the selected repository's default branch.
    pub fn deploy_app_hosting(&self, env: &AppHostingEnvironment) -> Result<AppHostingStatus> {
        self.call(Method::Post, &app_hosting_path(env, "/deploys")?, NO_BODY)
    }

    /// Schedule removal of the app server, database and bucket. `confirm` must name the project
    /// environment's UUID again, so a caller names what it removes; app-delivery refuses any other
    /// value with [`APP_HOSTING_REMOVAL_NOT_CONFIRMED_CODE`]. The receipt arrives on a later status
    /// once Hosting accepts the removal.
    pub fn remove_app_hosting(
        &self,
        env: &AppHostingEnvironment,
        confirm: &str,
    ) -> Result<AppHostingStatus> {
        let confirmation = confirm.trim();
        if confirmation.is_empty() {
            return Err(Error::InvalidInput(
                "app hosting removal needs the project environment UUID as its confirmation".into(),
            ));
        }
        let path = app_hosting_path(env, &format!("?confirm={}", percent_encode(confirmation)))?;
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Read how many server-side app environments the company may hold and holds.
    pub fn app_hosting_environment_limit(
        &self,
        company_slug: &str,
    ) -> Result<AppHostingEnvironmentLimit> {
        self.call(Method::Get, &app_hosting_limit_path(company_slug)?, NO_BODY)
    }

    /// Change the company's environment limit. Only a Custd platform operator may.
    pub fn set_app_hosting_environment_limit(
        &self,
        company_slug: &str,
        request: &AppHostingEnvironmentLimitRequest,
    ) -> Result<AppHostingEnvironmentLimit> {
        self.call(
            Method::Put,
            &app_hosting_limit_path(company_slug)?,
            Some(request),
        )
    }

    /// Ask for an export of the app's live database, or of the retained backup `request` names.
    pub fn request_app_hosting_database_export(
        &self,
        env: &AppHostingEnvironment,
        request: &AppHostingDatabaseExportRequest,
    ) -> Result<AppHostingDatabaseExport> {
        self.call(
            Method::Post,
            &app_hosting_path(env, "/database-exports")?,
            request.source_id.is_some().then_some(request),
        )
    }

    /// List the app's database exports, without links.
    pub fn app_hosting_database_exports(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingDatabaseExportList> {
        self.call(
            Method::Get,
            &app_hosting_path(env, "/database-exports")?,
            NO_BODY,
        )
    }

    /// Take a short-lived link to one finished export.
    pub fn download_app_hosting_database_export(
        &self,
        env: &AppHostingEnvironment,
        export_id: &str,
    ) -> Result<AppHostingDatabaseExportDownload> {
        let export = export_id.trim();
        if export.is_empty() {
            return Err(Error::InvalidInput(
                "app hosting export download needs an export id".into(),
            ));
        }
        let path = app_hosting_path(
            env,
            &format!("/database-exports/{}/download", percent_encode(export)),
        )?;
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Read the app's state.
    pub fn app_hosting_status(&self, env: &AppHostingEnvironment) -> Result<AppHostingStatus> {
        self.call(Method::Get, &app_hosting_path(env, "/status")?, NO_BODY)
    }

    /// Read the app's recent container output.
    pub fn app_hosting_logs(&self, env: &AppHostingEnvironment) -> Result<AppHostingLogs> {
        self.call(Method::Get, &app_hosting_path(env, "/logs")?, NO_BODY)
    }

    /// Read the environment's database and bucket.
    pub fn app_hosting_resources(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingResourceStatus> {
        self.call(Method::Get, &app_hosting_path(env, "/resources")?, NO_BODY)
    }

    /// Start connecting GitHub; open the returned install URL in a browser.
    pub fn connect_app_hosting_github(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingGitHubConnect> {
        self.call(
            Method::Post,
            &app_hosting_path(env, "/github/connect")?,
            NO_BODY,
        )
    }

    /// Finish a connection the same principal started, with what GitHub's redirect gave.
    pub fn complete_app_hosting_github(
        &self,
        env: &AppHostingEnvironment,
        request: &AppHostingGitHubCallbackRequest,
    ) -> Result<AppHostingGitHubCallback> {
        let path = app_hosting_path(env, "/github/callback")?;
        self.call(Method::Post, &path, Some(request))
    }

    /// Select the environment's repository; a declaration names it by its UUID.
    pub fn select_app_hosting_repository(
        &self,
        env: &AppHostingEnvironment,
        request: &AppHostingGitHubRepositoryRequest,
    ) -> Result<AppHostingGitHubRepositorySelection> {
        let path = app_hosting_path(env, "/github/repository")?;
        self.call(Method::Post, &path, Some(request))
    }

    /// Read the environment's current declaration.
    pub fn app_hosting_declaration(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingDeclarationResponse> {
        self.call(
            Method::Get,
            &app_hosting_path(env, "/declaration")?,
            NO_BODY,
        )
    }

    /// Read the environment's selected repository, if one is connected.
    pub fn app_hosting_repository(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingSelectedRepository> {
        self.call(
            Method::Get,
            &app_hosting_path(env, "/github/repository")?,
            NO_BODY,
        )
    }

    /// List the company's app hosting environments with one state each.
    pub fn list_app_hosting_environments(
        &self,
        company_slug: &str,
    ) -> Result<AppHostingEnvironmentList> {
        let company = company_slug.trim();
        if company.is_empty() {
            return Err(Error::InvalidInput(
                "app hosting needs a company slug".into(),
            ));
        }
        let path = format!(
            "/api/v1/app-hosting/companies/{}/environments",
            percent_encode(company)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Read the company's GitHub App installations and the repositories they show.
    pub fn app_hosting_github(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingGitHubConnection> {
        self.call(Method::Get, &app_hosting_path(env, "/github")?, NO_BODY)
    }

    /// Read retained server container log lines for one window.
    pub fn app_hosting_log_history(
        &self,
        env: &AppHostingEnvironment,
        query: &AppHostingLogHistoryQuery,
    ) -> Result<AppHostingLogHistory> {
        let mut params = Vec::new();
        if let Some(start) = query
            .start
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            params.push(format!("start={}", percent_encode(start)));
        }
        if let Some(end) = query
            .end
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            params.push(format!("end={}", percent_encode(end)));
        }
        if let Some(limit) = query.limit.filter(|&n| n > 0) {
            params.push(format!("limit={limit}"));
        }
        let suffix = if params.is_empty() {
            "/log-history".to_string()
        } else {
            format!("/log-history?{}", params.join("&"))
        };
        self.call(Method::Get, &app_hosting_path(env, &suffix)?, NO_BODY)
    }

    /// Overwrite the app's live database from one finished export; `confirm` must be true.
    pub fn request_app_hosting_database_restore(
        &self,
        env: &AppHostingEnvironment,
        request: &AppHostingDatabaseRestoreRequest,
    ) -> Result<AppHostingDatabaseRestore> {
        let export_id = request.export_id.trim();
        if export_id.is_empty() {
            return Err(Error::InvalidInput(
                "app hosting database restore needs an export id".into(),
            ));
        }
        let payload = AppHostingDatabaseRestoreRequest {
            export_id: export_id.to_owned(),
            confirm: request.confirm,
        };
        self.call(
            Method::Post,
            &app_hosting_path(env, "/database-restores")?,
            Some(&payload),
        )
    }

    /// Read one database restore operation's status and phase.
    pub fn app_hosting_database_restore(
        &self,
        env: &AppHostingEnvironment,
        restore_id: &str,
    ) -> Result<AppHostingDatabaseRestore> {
        let restore = restore_id.trim();
        if restore.is_empty() {
            return Err(Error::InvalidInput(
                "app hosting database restore needs a restore id".into(),
            ));
        }
        let path = app_hosting_path(
            env,
            &format!("/database-restores/{}", percent_encode(restore)),
        )?;
        self.call(Method::Get, &path, NO_BODY)
    }

    /// List each declared scheduled job's current state and recent runs.
    pub fn app_hosting_schedules(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingScheduleJobs> {
        self.call(Method::Get, &app_hosting_path(env, "/schedules")?, NO_BODY)
    }

    /// Read one scheduled job run's container output on demand.
    pub fn app_hosting_schedule_run_log(
        &self,
        env: &AppHostingEnvironment,
        run_name: &str,
    ) -> Result<AppHostingScheduleRunLog> {
        let run = run_name.trim();
        if run.is_empty() {
            return Err(Error::InvalidInput(
                "app hosting schedule run log needs a run name".into(),
            ));
        }
        let path = app_hosting_path(env, &format!("/schedules/runs/{}/log", percent_encode(run)))?;
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Pause future scheduled runs of one declared job.
    pub fn pause_app_hosting_schedule(&self, env: &AppHostingEnvironment, key: &str) -> Result<()> {
        self.call(Method::Post, &schedule_path(env, key, "/pause")?, NO_BODY)
    }

    /// Resume future scheduled runs of one paused declared job.
    pub fn resume_app_hosting_schedule(
        &self,
        env: &AppHostingEnvironment,
        key: &str,
    ) -> Result<()> {
        self.call(Method::Post, &schedule_path(env, key, "/resume")?, NO_BODY)
    }

    /// Queue an immediate run of one declared job.
    pub fn run_app_hosting_schedule_now(
        &self,
        env: &AppHostingEnvironment,
        key: &str,
    ) -> Result<AppHostingScheduleRunAccepted> {
        self.call(Method::Post, &schedule_path(env, key, "/run")?, NO_BODY)
    }

    /// List the environment's retained database backups.
    pub fn list_app_hosting_database_backup_sources(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingBackupSourceList> {
        self.call(
            Method::Get,
            &app_hosting_path(env, "/database-backup-sources")?,
            NO_BODY,
        )
    }

    /// Ask Hosting to refresh the environment's catalogue of retained database backups.
    pub fn refresh_app_hosting_database_backup_sources(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingBackupSourceList> {
        self.call(
            Method::Post,
            &app_hosting_path(env, "/database-backup-sources/refresh")?,
            NO_BODY,
        )
    }

    /// List every per-organisation PostgreSQL database in the project environment.
    pub fn list_app_hosting_org_databases(
        &self,
        env: &AppHostingEnvironment,
    ) -> Result<AppHostingOrgDatabaseList> {
        self.call(
            Method::Get,
            &app_hosting_path(env, "/org-databases")?,
            NO_BODY,
        )
    }

    /// Provision and migrate one organisation's dedicated PostgreSQL database.
    pub fn ensure_app_hosting_org_database(
        &self,
        env: &AppHostingEnvironment,
        organisation_uuid: &str,
    ) -> Result<AppHostingOrgDatabase> {
        let org = organisation_uuid.trim();
        if org.is_empty() {
            return Err(Error::InvalidInput(
                "org database needs an organisation uuid".into(),
            ));
        }
        #[derive(Serialize)]
        #[serde(rename_all = "camelCase")]
        struct EnsureOrgDatabaseBody<'a> {
            organisation_uuid: &'a str,
        }
        self.call(
            Method::Post,
            &app_hosting_path(env, "/org-databases")?,
            Some(&EnsureOrgDatabaseBody {
                organisation_uuid: org,
            }),
        )
    }

    /// Read one organisation database with live traffic readiness.
    pub fn app_hosting_org_database(
        &self,
        env: &AppHostingEnvironment,
        organisation_uuid: &str,
    ) -> Result<AppHostingOrgDatabase> {
        self.call(
            Method::Get,
            &org_database_path(env, organisation_uuid, "")?,
            NO_BODY,
        )
    }

    /// Run database migrations across every active organisation database.
    pub fn start_app_hosting_org_database_fleet_migration(
        &self,
        env: &AppHostingEnvironment,
        release_version: Option<&str>,
    ) -> Result<AppHostingFleetMigration> {
        #[derive(Serialize)]
        #[serde(rename_all = "camelCase")]
        struct FleetMigrationBody<'a> {
            #[serde(skip_serializing_if = "Option::is_none")]
            release_version: Option<&'a str>,
        }
        let version = release_version.map(str::trim).filter(|s| !s.is_empty());
        self.call(
            Method::Post,
            &app_hosting_path(env, "/org-databases/migrate")?,
            Some(&FleetMigrationBody {
                release_version: version,
            }),
        )
    }

    /// Read one tracked fleet migration and its target statuses.
    pub fn app_hosting_org_database_fleet_migration(
        &self,
        env: &AppHostingEnvironment,
        migration_uuid: &str,
    ) -> Result<AppHostingFleetMigration> {
        self.call(
            Method::Get,
            &fleet_migration_path(env, migration_uuid, "")?,
            NO_BODY,
        )
    }

    /// Retry only failed or incomplete targets in one fleet migration.
    pub fn retry_app_hosting_org_database_fleet_migration(
        &self,
        env: &AppHostingEnvironment,
        migration_uuid: &str,
    ) -> Result<AppHostingFleetMigration> {
        self.call(
            Method::Post,
            &fleet_migration_path(env, migration_uuid, "/retry")?,
            NO_BODY,
        )
    }

    /// Trigger a single-organisation scoped PITR restore.
    pub fn restore_app_hosting_org_database(
        &self,
        env: &AppHostingEnvironment,
        organisation_uuid: &str,
        request: &AppHostingOrgDatabaseRestoreRequest,
    ) -> Result<AppHostingScopedDatabaseRestore> {
        let payload = AppHostingOrgDatabaseRestoreRequest {
            recovery_target_time: request
                .recovery_target_time
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_owned),
            confirm: request.confirm,
        };
        self.call(
            Method::Post,
            &org_database_path(env, organisation_uuid, "/restore")?,
            Some(&payload),
        )
    }

    /// Retire one organisation database after retention days.
    pub fn retire_app_hosting_org_database(
        &self,
        env: &AppHostingEnvironment,
        organisation_uuid: &str,
        request: &AppHostingOrgDatabaseRetireRequest,
    ) -> Result<AppHostingOrgDatabase> {
        self.call(
            Method::Post,
            &org_database_path(env, organisation_uuid, "/retire")?,
            Some(request),
        )
    }

    /// List object versions in the project environment's private bucket.
    pub fn list_app_hosting_bucket_versions(
        &self,
        env: &AppHostingEnvironment,
        query: &AppHostingBucketVersionQuery,
    ) -> Result<AppHostingBucketObjectVersionPage> {
        if let Some(limit) = query.limit
            && limit < 0
        {
            return Err(Error::InvalidInput(
                "app hosting bucket version limit must be positive".into(),
            ));
        }
        let mut params = Vec::new();
        if let Some(prefix) = query.prefix.as_deref().filter(|s| !s.is_empty()) {
            params.push(format!("prefix={}", percent_encode(prefix)));
        }
        if let Some(key_marker) = query.key_marker.as_deref().filter(|s| !s.is_empty()) {
            params.push(format!("keyMarker={}", percent_encode(key_marker)));
        }
        if let Some(version_id_marker) =
            query.version_id_marker.as_deref().filter(|s| !s.is_empty())
        {
            params.push(format!(
                "versionIdMarker={}",
                percent_encode(version_id_marker)
            ));
        }
        if let Some(limit) = query.limit.filter(|&n| n > 0) {
            params.push(format!("limit={limit}"));
        }
        let suffix = if params.is_empty() {
            "/bucket/versions".to_string()
        } else {
            format!("/bucket/versions?{}", params.join("&"))
        };
        self.call(Method::Get, &app_hosting_path(env, &suffix)?, NO_BODY)
    }

    /// Restore a prior version of a bucket object as the current object; `confirm` must be true.
    pub fn restore_app_hosting_bucket_object(
        &self,
        env: &AppHostingEnvironment,
        request: &AppHostingBucketObjectRestoreRequest,
    ) -> Result<AppHostingBucketObjectRestore> {
        let key = request.key.trim();
        if key.is_empty() {
            return Err(Error::InvalidInput(
                "app hosting bucket object restore needs a key".into(),
            ));
        }
        let version_id = request.version_id.trim();
        if version_id.is_empty() {
            return Err(Error::InvalidInput(
                "app hosting bucket object restore needs a version id".into(),
            ));
        }
        let payload = AppHostingBucketObjectRestoreRequest {
            key: key.to_owned(),
            version_id: version_id.to_owned(),
            confirm: request.confirm,
        };
        self.call(
            Method::Post,
            &app_hosting_path(env, "/bucket/restore")?,
            Some(&payload),
        )
    }
}

fn org_database_path(
    env: &AppHostingEnvironment,
    organisation_uuid: &str,
    suffix: &str,
) -> Result<String> {
    let trimmed = organisation_uuid.trim();
    if trimmed.is_empty() {
        return Err(Error::InvalidInput(
            "org database needs an organisation uuid".into(),
        ));
    }
    app_hosting_path(
        env,
        &format!("/org-databases/{}{suffix}", percent_encode(trimmed)),
    )
}

fn fleet_migration_path(
    env: &AppHostingEnvironment,
    migration_uuid: &str,
    suffix: &str,
) -> Result<String> {
    let trimmed = migration_uuid.trim();
    if trimmed.is_empty() {
        return Err(Error::InvalidInput(
            "org database fleet migration needs a migration uuid".into(),
        ));
    }
    app_hosting_path(
        env,
        &format!(
            "/org-databases/migrations/{}{suffix}",
            percent_encode(trimmed)
        ),
    )
}

fn schedule_path(env: &AppHostingEnvironment, key: &str, action: &str) -> Result<String> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return Err(Error::InvalidInput(
            "app hosting schedule needs a key".into(),
        ));
    }
    app_hosting_path(
        env,
        &format!("/schedules/{}{action}", percent_encode(trimmed)),
    )
}
