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
    AppHostingResourceStatus, AppHostingScheduleJobs, AppHostingScheduleRunAccepted,
    AppHostingScheduleRunLog, AppHostingScopedDatabaseRestore, AppHostingSelectedRepository,
    AppHostingStatus, ResourceUsageLive, ResourceUsageRange, ResourceUsageReport,
    ResourceUsageSpeed,
};

use super::round_trip;
use crate::{Row, bodiless, row};

fn env() -> AppHostingEnvironment {
    AppHostingEnvironment {
        company_slug: "acme".into(),
        project_environment_uuid: "env-1".into(),
    }
}

pub fn rows() -> Vec<Row> {
    let mut rows = limit_export_rows();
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
    ]
}
