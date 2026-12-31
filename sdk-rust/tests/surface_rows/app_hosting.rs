use custd_sdk::{
    AppHostingBackupSourceList, AppHostingBucketObjectRestore,
    AppHostingBucketObjectRestoreRequest, AppHostingBucketObjectVersionPage,
    AppHostingBucketVersionQuery, AppHostingDatabaseExport, AppHostingDatabaseExportDownload,
    AppHostingDatabaseExportList, AppHostingDatabaseExportRequest, AppHostingDatabaseRestore,
    AppHostingDatabaseRestoreRequest, AppHostingDeclaration, AppHostingDeclarationResponse,
    AppHostingDomain, AppHostingDomainList, AppHostingDomainRequest, AppHostingEnvironment,
    AppHostingEnvironmentLimit, AppHostingEnvironmentLimitRequest, AppHostingEnvironmentList,
    AppHostingFleetMigration, AppHostingGitHubCallback, AppHostingGitHubCallbackRequest,
    AppHostingGitHubConnect, AppHostingGitHubConnection, AppHostingGitHubRepositoryRequest,
    AppHostingGitHubRepositorySelection, AppHostingLogHistory, AppHostingLogHistoryQuery,
    AppHostingLogs, AppHostingOrgDatabase, AppHostingOrgDatabaseList,
    AppHostingOrgDatabaseRestoreRequest, AppHostingOrgDatabaseRetireRequest,
    AppHostingPrivateAccessApproveRequestBody, AppHostingPrivateAccessBulkRevoke,
    AppHostingPrivateAccessConnector, AppHostingPrivateAccessConnectorList,
    AppHostingPrivateAccessConnectorTarget, AppHostingPrivateAccessConnectorTargetList,
    AppHostingPrivateAccessCreateConnectorRequest,
    AppHostingPrivateAccessCreateConnectorTargetRequest,
    AppHostingPrivateAccessCreateConnectorTargetRequestProtocol,
    AppHostingPrivateAccessCreateGrantRequest, AppHostingPrivateAccessCreateGrantRequestScope,
    AppHostingPrivateAccessCreateRequestBody, AppHostingPrivateAccessCreateRequestBodyScope,
    AppHostingPrivateAccessCreateTargetRequest, AppHostingPrivateAccessCreateTargetRequestKind,
    AppHostingPrivateAccessCreateTargetRequestProtocol, AppHostingPrivateAccessCurrentAccess,
    AppHostingPrivateAccessDecisionNoteBody, AppHostingPrivateAccessDevice,
    AppHostingPrivateAccessDeviceList, AppHostingPrivateAccessEnrollDeviceRequest,
    AppHostingPrivateAccessGrant, AppHostingPrivateAccessGrantList, AppHostingPrivateAccessHistory,
    AppHostingPrivateAccessOverview, AppHostingPrivateAccessRequest,
    AppHostingPrivateAccessRequestList, AppHostingPrivateAccessRevokeOwnerRequest,
    AppHostingPrivateAccessTarget, AppHostingPrivateAccessTargetList,
    AppHostingPrivateAccessTargetModeRequest, AppHostingPrivateAccessTargetModeRequestAccessMode,
    AppHostingPrivateAccessTargetModeResult, AppHostingResourceStatus, AppHostingScheduleJobs,
    AppHostingScheduleRunAccepted, AppHostingScheduleRunLog, AppHostingScopedDatabaseRestore,
    AppHostingSelectedRepository, AppHostingSiteCopy, AppHostingSiteCopyAccessCredential,
    AppHostingSiteCopyCapturedMailMessage, AppHostingSiteCopyCapturedMailPage,
    AppHostingSiteCopyCheckPagesRequest, AppHostingSiteCopyConfirmImportRequest,
    AppHostingSiteCopyFileInput, AppHostingSiteCopyFileReplacement, AppHostingSiteCopyImport,
    AppHostingSiteCopyImportDiscard, AppHostingSiteCopyImportUploadFile, AppHostingSiteCopyList,
    AppHostingSiteCopyOpenImportRequest, AppHostingSiteCopyPageCheck, AppHostingSiteCopyRecovery,
    AppHostingSiteCopyReplaceFilesRequest, AppHostingSiteCopyRequest,
    AppHostingSiteCopyUpdateImportSettingsRequest, AppHostingStatus,
    GetAppHostingPrivateAccessIncludeTls, ListAppHostingPrivateAccessRequestsStatus,
    ResourceUsageLive, ResourceUsageRange, ResourceUsageReport, ResourceUsageSpeed,
};

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row};

fn env() -> AppHostingEnvironment {
    AppHostingEnvironment {
        company_slug: "acme".into(),
        project_environment_uuid: "env-1".into(),
    }
}

pub fn rows() -> Vec<Row> {
    let mut rows = limit_export_rows();
    rows.extend(site_copy_rows());
    rows.extend(domain_rows());
    rows.extend(vec![
        bodiless(
            "app-delivery PUT /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/secrets/{name}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/secrets/API_KEY",
            |c| drop(c.custd.set_app_hosting_secret(&env(), "API_KEY", "value")),
        ),
        bodiless(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/server-credential",
            "/api/v1/app-hosting/companies/acme/environments/env-1/server-credential",
            |c| drop(c.custd.give_app_hosting_server_credential(&env())),
        ),
        row(
            "app-delivery PUT /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/declaration",
            "/api/v1/app-hosting/companies/acme/environments/env-1/declaration",
            |c| {
                let _ = c
                    .custd
                    .declare_app_hosting(&env(), &AppHostingDeclaration::default());
            },
            round_trip::<AppHostingDeclarationResponse>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/deploys",
            "/api/v1/app-hosting/companies/acme/environments/env-1/deploys",
            |c| {
                let _ = c.custd.deploy_app_hosting(&env());
            },
            round_trip::<AppHostingStatus>,
        ),
        row(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1?confirm=env-1",
            |c| {
                let _ = c.custd.remove_app_hosting(&env(), "env-1");
            },
            round_trip::<AppHostingStatus>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/status",
            "/api/v1/app-hosting/companies/acme/environments/env-1/status",
            |c| {
                let _ = c.custd.app_hosting_status(&env());
            },
            round_trip::<AppHostingStatus>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/logs",
            "/api/v1/app-hosting/companies/acme/environments/env-1/logs",
            |c| {
                let _ = c.custd.app_hosting_logs(&env());
            },
            round_trip::<AppHostingLogs>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/resources",
            "/api/v1/app-hosting/companies/acme/environments/env-1/resources",
            |c| {
                let _ = c.custd.app_hosting_resources(&env());
            },
            round_trip::<AppHostingResourceStatus>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github/connect",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github/connect",
            |c| {
                let _ = c.custd.connect_app_hosting_github(&env());
            },
            round_trip::<AppHostingGitHubConnect>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github/callback",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github/callback",
            |c| {
                let _ = c.custd.complete_app_hosting_github(
                    &env(),
                    &AppHostingGitHubCallbackRequest::default(),
                );
            },
            round_trip::<AppHostingGitHubCallback>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github/repository",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github/repository",
            |c| {
                let _ = c.custd.select_app_hosting_repository(
                    &env(),
                    &AppHostingGitHubRepositoryRequest::default(),
                );
            },
            round_trip::<AppHostingGitHubRepositorySelection>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/declaration",
            "/api/v1/app-hosting/companies/acme/environments/env-1/declaration",
            |c| {
                let _ = c.custd.app_hosting_declaration(&env());
            },
            round_trip::<AppHostingDeclarationResponse>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github/repository",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github/repository",
            |c| {
                let _ = c.custd.app_hosting_repository(&env());
            },
            round_trip::<AppHostingSelectedRepository>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments",
            "/api/v1/app-hosting/companies/acme/environments",
            |c| {
                let _ = c.custd.list_app_hosting_environments("acme");
            },
            round_trip::<AppHostingEnvironmentList>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github",
            |c| {
                let _ = c.custd.app_hosting_github(&env());
            },
            round_trip::<AppHostingGitHubConnection>,
        ),
    ]);
    rows
}

fn limit_export_rows() -> Vec<Row> {
    vec![
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environment-limit",
            "/api/v1/app-hosting/companies/acme/environment-limit",
            |c| {
                let _ = c.custd.app_hosting_environment_limit("acme");
            },
            round_trip::<AppHostingEnvironmentLimit>,
        ),
        row(
            "app-delivery PUT /api/v1/app-hosting/companies/{companySlug}/environment-limit",
            "/api/v1/app-hosting/companies/acme/environment-limit",
            |c| {
                let _ = c.custd.set_app_hosting_environment_limit(
                    "acme",
                    &AppHostingEnvironmentLimitRequest { limit: 3 },
                );
            },
            round_trip::<AppHostingEnvironmentLimit>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/database-exports",
            "/api/v1/app-hosting/companies/acme/environments/env-1/database-exports",
            |c| {
                let _ = c.custd.request_app_hosting_database_export(
                    &env(),
                    Some(&AppHostingDatabaseExportRequest::default()),
                );
            },
            round_trip::<AppHostingDatabaseExport>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/database-exports",
            "/api/v1/app-hosting/companies/acme/environments/env-1/database-exports",
            |c| {
                let _ = c.custd.app_hosting_database_exports(&env());
            },
            round_trip::<AppHostingDatabaseExportList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/database-exports/{exportId}/download",
            "/api/v1/app-hosting/companies/acme/environments/env-1/database-exports/exp-1/download",
            |c| {
                let _ = c
                    .custd
                    .download_app_hosting_database_export(&env(), "exp-1");
            },
            round_trip::<AppHostingDatabaseExportDownload>,
        ),
    ]
}

fn site_copy_rows() -> Vec<Row> {
    vec![
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies",
            |c| {
                let _ = c.custd.create_app_hosting_site_copy(
                    &env(),
                    &AppHostingSiteCopyRequest {
                        expires_in_minutes: Some(60),
                    },
                );
            },
            round_trip::<AppHostingSiteCopy>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies",
            |c| {
                let _ = c.custd.app_hosting_site_copies(&env());
            },
            round_trip::<AppHostingSiteCopyList>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1",
            |c| {
                let _ = c.custd.app_hosting_site_copy(&env(), "copy-1");
            },
            round_trip::<AppHostingSiteCopy>,
        ),
        row(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1",
            |c| {
                let _ = c.custd.delete_app_hosting_site_copy(&env(), "copy-1");
            },
            round_trip::<AppHostingSiteCopy>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/access-credential",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/access-credential",
            |c| {
                let _ = c
                    .custd
                    .issue_app_hosting_site_copy_access_credential(&env(), "copy-1");
            },
            round_trip::<AppHostingSiteCopyAccessCredential>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/captured-mail",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/captured-mail?search=reset&limit=20",
            |c| {
                let _ = c.custd.list_app_hosting_site_copy_captured_mail(
                    &env(),
                    "copy-1",
                    Some("reset"),
                    Some(20),
                );
            },
            round_trip::<AppHostingSiteCopyCapturedMailPage>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/captured-mail/{messageId}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/captured-mail/msg-1",
            |c| {
                let _ = c
                    .custd
                    .get_app_hosting_site_copy_captured_mail(&env(), "copy-1", "msg-1");
            },
            round_trip::<AppHostingSiteCopyCapturedMailMessage>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/file-replacements",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/file-replacements",
            |c| {
                let _ = c.custd.replace_app_hosting_site_copy_files(
                    &env(),
                    "copy-1",
                    &AppHostingSiteCopyReplaceFilesRequest {
                        files: vec![AppHostingSiteCopyFileInput {
                            path: "wp-content/a.php".to_owned(),
                            expected_sha256: Some("0123456789abcdef".to_owned()),
                            content_base64: "PD9waHA=".to_owned(),
                        }],
                    },
                );
            },
            round_trip::<AppHostingSiteCopyFileReplacement>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/file-replacements/{taskUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/file-replacements/task-1",
            |c| {
                let _ =
                    c.custd
                        .get_app_hosting_site_copy_file_replacement(&env(), "copy-1", "task-1");
            },
            round_trip::<AppHostingSiteCopyFileReplacement>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/imports",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports",
            |c| {
                let _ = c.custd.open_app_hosting_site_copy_import(
                    &env(),
                    "copy-1",
                    &AppHostingSiteCopyOpenImportRequest {
                        files: vec![AppHostingSiteCopyImportUploadFile {
                            name: "site.zip".to_owned(),
                            bytes: 1024,
                        }],
                    },
                );
            },
            round_trip::<AppHostingSiteCopyImport>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/imports/{importUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1",
            |c| {
                let _ = c
                    .custd
                    .get_app_hosting_site_copy_import(&env(), "copy-1", "imp-1");
            },
            round_trip::<AppHostingSiteCopyImport>,
        ),
        row(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/imports/{importUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1",
            |c| {
                let _ = c
                    .custd
                    .discard_app_hosting_site_copy_import(&env(), "copy-1", "imp-1");
            },
            round_trip::<AppHostingSiteCopyImportDiscard>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/imports/{importUuid}/files",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1/files",
            |c| {
                let _ = c.custd.upload_app_hosting_site_copy_import_file(
                    &env(),
                    "copy-1",
                    "imp-1",
                    "site.zip",
                    b"PK",
                );
            },
            round_trip::<AppHostingSiteCopyImport>,
        ),
        row(
            "app-delivery PUT /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/imports/{importUuid}/settings",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1/settings",
            |c| {
                let _ = c.custd.update_app_hosting_site_copy_import_settings(
                    &env(),
                    "copy-1",
                    "imp-1",
                    &AppHostingSiteCopyUpdateImportSettingsRequest {
                        table_prefix: Some("wp_".to_owned()),
                        old_address: Some("https://old.example".to_owned()),
                        check_old_links: true,
                    },
                );
            },
            round_trip::<AppHostingSiteCopyImport>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/imports/{importUuid}/retry-staging",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1/retry-staging",
            |c| {
                let _ =
                    c.custd
                        .retry_app_hosting_site_copy_import_staging(&env(), "copy-1", "imp-1");
            },
            round_trip::<AppHostingSiteCopyImport>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/imports/{importUuid}/confirm",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1/confirm",
            |c| {
                let _ = c.custd.confirm_app_hosting_site_copy_import(
                    &env(),
                    "copy-1",
                    "imp-1",
                    &AppHostingSiteCopyConfirmImportRequest {
                        php_version: Some("8.3".to_owned()),
                    },
                );
            },
            round_trip::<AppHostingSiteCopyRecovery>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/recoveries/{recoveryUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/recoveries/rec-1",
            |c| {
                let _ = c
                    .custd
                    .get_app_hosting_site_copy_recovery(&env(), "copy-1", "rec-1");
            },
            round_trip::<AppHostingSiteCopyRecovery>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/recoveries/{recoveryUuid}/cancel",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/recoveries/rec-1/cancel",
            |c| {
                let _ = c
                    .custd
                    .cancel_app_hosting_site_copy_recovery(&env(), "copy-1", "rec-1");
            },
            round_trip::<AppHostingSiteCopyRecovery>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/recoveries/{recoveryUuid}/retry",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/recoveries/rec-1/retry",
            |c| {
                let _ = c
                    .custd
                    .retry_app_hosting_site_copy_recovery(&env(), "copy-1", "rec-1");
            },
            round_trip::<AppHostingSiteCopyRecovery>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/page-checks",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/page-checks",
            |c| {
                let _ = c.custd.check_app_hosting_site_copy_pages(
                    &env(),
                    "copy-1",
                    &AppHostingSiteCopyCheckPagesRequest {
                        pages: vec!["home".to_owned(), "checkout".to_owned()],
                        checkout_path: Some("/checkout".to_owned()),
                    },
                );
            },
            round_trip::<AppHostingSiteCopyPageCheck>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/page-checks/{taskUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/page-checks/task-1",
            |c| {
                let _ = c
                    .custd
                    .get_app_hosting_site_copy_page_check(&env(), "copy-1", "task-1");
            },
            round_trip::<AppHostingSiteCopyPageCheck>,
        ),
    ]
}

fn domain_rows() -> Vec<Row> {
    vec![
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/domains",
            "/api/v1/app-hosting/companies/acme/environments/env-1/domains",
            |c| {
                let _ = c.custd.app_hosting_domains(&env());
            },
            round_trip::<AppHostingDomainList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/domains",
            "/api/v1/app-hosting/companies/acme/environments/env-1/domains",
            |c| {
                let _ = c.custd.add_app_hosting_domain(
                    &env(),
                    &AppHostingDomainRequest {
                        hostname: "app.example.com".into(),
                        target: "pages".into(),
                    },
                );
            },
            round_trip::<AppHostingDomain>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/domains/{domainId}/check",
            "/api/v1/app-hosting/companies/acme/environments/env-1/domains/dom-1/check",
            |c| {
                let _ = c.custd.check_app_hosting_domain(&env(), "dom-1");
            },
            round_trip::<AppHostingDomain>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/domains/{domainId}/main",
            "/api/v1/app-hosting/companies/acme/environments/env-1/domains/dom-1/main",
            |c| {
                let _ = c.custd.make_app_hosting_domain_main(&env(), "dom-1");
            },
            round_trip::<AppHostingDomain>,
        ),
        bodiless(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/domains/{domainId}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/domains/dom-1",
            |c| drop(c.custd.remove_app_hosting_domain(&env(), "dom-1")),
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/log-history",
            "/api/v1/app-hosting/companies/acme/environments/env-1/log-history?start=2026-12-08T10%3A00%3A00Z&end=2026-12-08T11%3A00%3A00Z&limit=50",
            |c| {
                let _ = c.custd.app_hosting_log_history(
                    &env(),
                    &AppHostingLogHistoryQuery {
                        start: Some("2026-12-08T10:00:00Z".into()),
                        end: Some("2026-12-08T11:00:00Z".into()),
                        limit: Some(50),
                    },
                );
            },
            round_trip::<AppHostingLogHistory>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/usage",
            "/api/v1/app-hosting/companies/acme/environments/env-1/usage?range=24h",
            |c| {
                let _ = c
                    .custd
                    .app_hosting_usage(&env(), Some(ResourceUsageRange::Day));
            },
            round_trip::<ResourceUsageReport>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/usage/live",
            "/api/v1/app-hosting/companies/acme/environments/env-1/usage/live?speed=fastest",
            |c| {
                let _ = c
                    .custd
                    .app_hosting_usage_live(&env(), Some(ResourceUsageSpeed::Fastest));
            },
            round_trip::<ResourceUsageLive>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/database-restores",
            "/api/v1/app-hosting/companies/acme/environments/env-1/database-restores",
            |c| {
                let _ = c.custd.request_app_hosting_database_restore(
                    &env(),
                    &AppHostingDatabaseRestoreRequest {
                        export_id: "exp-1".into(),
                        confirm: true,
                    },
                );
            },
            round_trip::<AppHostingDatabaseRestore>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/database-restores/{restoreId}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/database-restores/res-1",
            |c| {
                let _ = c.custd.app_hosting_database_restore(&env(), "res-1");
            },
            round_trip::<AppHostingDatabaseRestore>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/schedules",
            "/api/v1/app-hosting/companies/acme/environments/env-1/schedules",
            |c| {
                let _ = c.custd.app_hosting_schedules(&env());
            },
            round_trip::<AppHostingScheduleJobs>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/schedules/runs/{runName}/log",
            "/api/v1/app-hosting/companies/acme/environments/env-1/schedules/runs/run-1/log",
            |c| {
                let _ = c.custd.app_hosting_schedule_run_log(&env(), "run-1");
            },
            round_trip::<AppHostingScheduleRunLog>,
        ),
        bodiless(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/schedules/{key}/pause",
            "/api/v1/app-hosting/companies/acme/environments/env-1/schedules/cleanup/pause",
            |c| drop(c.custd.pause_app_hosting_schedule(&env(), "cleanup")),
        ),
        bodiless(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/schedules/{key}/resume",
            "/api/v1/app-hosting/companies/acme/environments/env-1/schedules/cleanup/resume",
            |c| drop(c.custd.resume_app_hosting_schedule(&env(), "cleanup")),
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/schedules/{key}/run",
            "/api/v1/app-hosting/companies/acme/environments/env-1/schedules/cleanup/run",
            |c| {
                let _ = c.custd.run_app_hosting_schedule_now(&env(), "cleanup");
            },
            round_trip::<AppHostingScheduleRunAccepted>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/bucket/versions",
            "/api/v1/app-hosting/companies/acme/environments/env-1/bucket/versions?prefix=uploads%2F&keyMarker=uploads%2Fa&versionIdMarker=v0&limit=25",
            |c| {
                let _ = c.custd.list_app_hosting_bucket_versions(
                    &env(),
                    &AppHostingBucketVersionQuery {
                        prefix: Some("uploads/".into()),
                        key_marker: Some("uploads/a".into()),
                        version_id_marker: Some("v0".into()),
                        limit: Some(25),
                    },
                );
            },
            round_trip::<AppHostingBucketObjectVersionPage>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/bucket/restore",
            "/api/v1/app-hosting/companies/acme/environments/env-1/bucket/restore",
            |c| {
                let _ = c.custd.restore_app_hosting_bucket_object(
                    &env(),
                    &AppHostingBucketObjectRestoreRequest {
                        key: "uploads/a".into(),
                        version_id: "v1".into(),
                        confirm: true,
                    },
                );
            },
            round_trip::<AppHostingBucketObjectRestore>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/database-backup-sources",
            "/api/v1/app-hosting/companies/acme/environments/env-1/database-backup-sources",
            |c| drop(c.custd.list_app_hosting_database_backup_sources(&env())),
            round_trip::<AppHostingBackupSourceList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/database-backup-sources/refresh",
            "/api/v1/app-hosting/companies/acme/environments/env-1/database-backup-sources/refresh",
            |c| drop(c.custd.refresh_app_hosting_database_backup_sources(&env())),
            round_trip::<AppHostingBackupSourceList>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/org-databases",
            "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases",
            |c| drop(c.custd.list_app_hosting_org_databases(&env())),
            round_trip::<AppHostingOrgDatabaseList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/org-databases",
            "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases",
            |c| drop(c.custd.ensure_app_hosting_org_database(&env(), "o-1")),
            round_trip::<AppHostingOrgDatabase>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/org-databases/{organisationUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/o-1",
            |c| drop(c.custd.app_hosting_org_database(&env(), "o-1")),
            round_trip::<AppHostingOrgDatabase>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/org-databases/migrate",
            "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/migrate",
            |c| {
                drop(
                    c.custd
                        .start_app_hosting_org_database_fleet_migration(&env(), None),
                )
            },
            round_trip::<AppHostingFleetMigration>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/org-databases/migrations/{migrationUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/migrations/m-1",
            |c| {
                drop(
                    c.custd
                        .app_hosting_org_database_fleet_migration(&env(), "m-1"),
                )
            },
            round_trip::<AppHostingFleetMigration>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/org-databases/migrations/{migrationUuid}/retry",
            "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/migrations/m-1/retry",
            |c| {
                drop(
                    c.custd
                        .retry_app_hosting_org_database_fleet_migration(&env(), "m-1"),
                )
            },
            round_trip::<AppHostingFleetMigration>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/org-databases/{organisationUuid}/restore",
            "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/o-1/restore",
            |c| {
                drop(c.custd.restore_app_hosting_org_database(
                    &env(),
                    "o-1",
                    &AppHostingOrgDatabaseRestoreRequest {
                        confirm: true,
                        ..Default::default()
                    },
                ))
            },
            round_trip::<AppHostingScopedDatabaseRestore>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/org-databases/{organisationUuid}/retire",
            "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/o-1/retire",
            |c| {
                drop(c.custd.retire_app_hosting_org_database(
                    &env(),
                    "o-1",
                    &AppHostingOrgDatabaseRetireRequest {
                        confirm: true,
                        ..Default::default()
                    },
                ))
            },
            round_trip::<AppHostingOrgDatabase>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access?include_tls=false",
            |c| {
                drop(c.custd.get_app_hosting_private_access(
                    &env(),
                    Some(GetAppHostingPrivateAccessIncludeTls::False),
                ))
            },
            round_trip::<AppHostingPrivateAccessOverview>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/reconcile",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/reconcile",
            |c| drop(c.custd.reconcile_app_hosting_private_access(&env())),
            round_trip::<AppHostingPrivateAccessOverview>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/devices",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/devices?externalOwnerId=owner-1",
            |c| {
                drop(
                    c.custd
                        .list_app_hosting_private_access_devices(&env(), Some("owner-1")),
                )
            },
            round_trip::<AppHostingPrivateAccessDeviceList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/devices",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/devices",
            |c| {
                drop(c.custd.enroll_app_hosting_private_access_device(
                    &env(),
                    &AppHostingPrivateAccessEnrollDeviceRequest {
                        label: "MacBook Pro".into(),
                        public_key: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=".into(),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessDevice>,
        ),
        row(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/devices/{deviceUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/devices/dev-1",
            |c| {
                drop(
                    c.custd
                        .revoke_app_hosting_private_access_device(&env(), "dev-1"),
                )
            },
            round_trip::<AppHostingPrivateAccessDevice>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/devices/revoke-owner",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/devices/revoke-owner",
            |c| {
                drop(c.custd.revoke_app_hosting_private_access_owner_devices(
                    &env(),
                    &AppHostingPrivateAccessRevokeOwnerRequest {
                        external_owner_id: "owner-1".into(),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessBulkRevoke>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/targets",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/targets",
            |c| drop(c.custd.list_app_hosting_private_access_targets(&env())),
            round_trip::<AppHostingPrivateAccessTargetList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/targets",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/targets",
            |c| {
                drop(c.custd.create_app_hosting_private_access_target(
                    &env(),
                    &AppHostingPrivateAccessCreateTargetRequest {
                        kind: AppHostingPrivateAccessCreateTargetRequestKind::Database,
                        access_mode: Some("read-only".into()),
                        database_uuid: Some("db-1".into()),
                        hostname: Some("internal.example.com".into()),
                        port: Some(5432),
                        port_name: Some("pg".into()),
                        protocol: Some(AppHostingPrivateAccessCreateTargetRequestProtocol::Tcp),
                        workload_uuid: Some("wl-1".into()),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessTarget>,
        ),
        bodiless(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/targets/{targetUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/targets/tgt-1",
            |c| {
                drop(
                    c.custd
                        .delete_app_hosting_private_access_target(&env(), "tgt-1"),
                )
            },
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/grants",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/grants",
            |c| drop(c.custd.list_app_hosting_private_access_grants(&env())),
            round_trip::<AppHostingPrivateAccessGrantList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/grants",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/grants",
            |c| {
                drop(c.custd.create_app_hosting_private_access_grant(
                    &env(),
                    &AppHostingPrivateAccessCreateGrantRequest {
                        device_uuid: "dev-1".into(),
                        scope: Some(AppHostingPrivateAccessCreateGrantRequestScope::Target),
                        target_uuid: Some("tgt-1".into()),
                        expires_at: Some("2026-12-31T23:59:59Z".into()),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessGrant>,
        ),
        bodiless(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/grants/{grantUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/grants/gnt-1",
            |c| {
                drop(
                    c.custd
                        .delete_app_hosting_private_access_grant(&env(), "gnt-1"),
                )
            },
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/connectors",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connectors",
            |c| drop(c.custd.list_app_hosting_private_access_connectors(&env())),
            round_trip::<AppHostingPrivateAccessConnectorList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/connectors",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connectors",
            |c| {
                drop(c.custd.create_app_hosting_private_access_connector(
                    &env(),
                    &AppHostingPrivateAccessCreateConnectorRequest {
                        label: "HQ Connector".into(),
                        public_key: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=".into(),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessConnector>,
        ),
        bodiless(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/connectors/{connectorUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connectors/conn-1",
            |c| {
                drop(
                    c.custd
                        .delete_app_hosting_private_access_connector(&env(), "conn-1"),
                )
            },
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/connector-targets",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connector-targets",
            |c| {
                drop(
                    c.custd
                        .list_app_hosting_private_access_connector_targets(&env()),
                )
            },
            round_trip::<AppHostingPrivateAccessConnectorTargetList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/connector-targets",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connector-targets",
            |c| {
                drop(c.custd.create_app_hosting_private_access_connector_target(
                    &env(),
                    &AppHostingPrivateAccessCreateConnectorTargetRequest {
                        connector_uuid: "conn-1".into(),
                        label: "ERP DB".into(),
                        remote_host: "10.0.1.10".into(),
                        remote_port: 5432,
                        protocol: Some(
                            AppHostingPrivateAccessCreateConnectorTargetRequestProtocol::Tcp,
                        ),
                        workload_uuid: Some("wl-1".into()),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessConnectorTarget>,
        ),
        bodiless(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/connector-targets/{connectorTargetUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connector-targets/ctgt-1",
            |c| {
                drop(
                    c.custd
                        .delete_app_hosting_private_access_connector_target(&env(), "ctgt-1"),
                )
            },
        ),
        row(
            "app-delivery PATCH /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/targets/{targetUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/targets/tgt-1",
            |c| {
                drop(c.custd.update_app_hosting_private_access_target_mode(
                    &env(),
                    "tgt-1",
                    &AppHostingPrivateAccessTargetModeRequest {
                        access_mode:
                            AppHostingPrivateAccessTargetModeRequestAccessMode::RequestOnly,
                        dry_run: true,
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessTargetModeResult>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/requests",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests?status=pending",
            |c| {
                drop(c.custd.list_app_hosting_private_access_requests(
                    &env(),
                    Some(ListAppHostingPrivateAccessRequestsStatus::Pending),
                ))
            },
            round_trip::<AppHostingPrivateAccessRequestList>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/requests",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests",
            |c| {
                drop(c.custd.create_app_hosting_private_access_request(
                    &env(),
                    &AppHostingPrivateAccessCreateRequestBody {
                        device_uuid: "dev-1".into(),
                        requested_duration_minutes: 60,
                        reason: "Investigate prod incident".into(),
                        scope: Some(AppHostingPrivateAccessCreateRequestBodyScope::Target),
                        target_uuid: Some("tgt-1".into()),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessRequest>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/requests/{requestUuid}/approve",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests/req-1/approve",
            |c| {
                drop(c.custd.approve_app_hosting_private_access_request(
                    &env(),
                    "req-1",
                    &AppHostingPrivateAccessApproveRequestBody {
                        approved_duration_minutes: Some(30),
                        decision_note: Some("Approved for incident triage".into()),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessRequest>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/requests/{requestUuid}/deny",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests/req-1/deny",
            |c| {
                drop(c.custd.deny_app_hosting_private_access_request(
                    &env(),
                    "req-1",
                    &AppHostingPrivateAccessDecisionNoteBody {
                        decision_note: Some("Use staging instead".into()),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessRequest>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/requests/{requestUuid}/cancel",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests/req-1/cancel",
            |c| {
                drop(c.custd.cancel_app_hosting_private_access_request(
                    &env(),
                    "req-1",
                    &AppHostingPrivateAccessDecisionNoteBody {
                        decision_note: Some("No longer needed".into()),
                    },
                ))
            },
            round_trip::<AppHostingPrivateAccessRequest>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/current-access",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/current-access",
            |c| {
                drop(
                    c.custd
                        .get_app_hosting_private_access_current_access(&env()),
                )
            },
            round_trip::<AppHostingPrivateAccessCurrentAccess>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/current-access/export",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/current-access/export?format=json",
            |c| {
                drop(
                    c.custd
                        .export_app_hosting_private_access_current_access(&env()),
                )
            },
            round_trip::<AppHostingPrivateAccessCurrentAccess>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/history",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/history?since=2026-12-01T00%3A00%3A00Z&until=2026-12-31T23%3A59%3A59Z&limit=50",
            |c| {
                drop(c.custd.get_app_hosting_private_access_history(
                    &env(),
                    Some("2026-12-01T00:00:00Z"),
                    Some("2026-12-31T23:59:59Z"),
                    Some(50),
                ))
            },
            round_trip::<AppHostingPrivateAccessHistory>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/private-access/history/export",
            "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/history/export?format=json&since=2026-12-01T00%3A00%3A00Z&until=2026-12-31T23%3A59%3A59Z",
            |c| {
                drop(c.custd.export_app_hosting_private_access_history(
                    &env(),
                    Some("2026-12-01T00:00:00Z"),
                    Some("2026-12-31T23:59:59Z"),
                ))
            },
            round_trip::<AppHostingPrivateAccessHistory>,
        ),
    ]
}
