use custd_sdk::{
    AppEnvironmentAlertDestination, AppErrorMessageCaptureResponse, AppLinkSuggestionsResponse,
    ErrorIssue, ErrorIssueDetail, ErrorIssueExport, ErrorIssueExportListResponse,
    ErrorIssueExportRequest, ErrorIssueExportRow, ErrorIssueListQuery, ErrorIssueListResponse,
    ErrorIssueStateRequest, ErrorIssuesSort, ErrorIssuesState, ErrorMessageCaptureRequest,
    ErrorSourceMapListResponse, ErrorSourceMapReleaseDeleteResponse, ErrorSourceMapSummary,
    ErrorSourceMapUploadRequest, MobileErrorIntakeRequest, MobileErrorIntakeResponse,
    MobileErrorKey, MobileErrorKeyCreateRequest, MobileErrorKeyCreateResponse,
    MobileErrorKeyEnabledRequest, MobileErrorKeyListResponse, MobileErrorKeyRotateRequest,
    MobileErrorKeyRotateResponse, ReleaseCommitRequest, ReleaseCommitSummary,
    ReleaseRetentionHorizon, ServerErrorSite, ServerErrorSiteEnabledRequest,
    ServerErrorSiteKeyResponse, Site, SiteAlertDestinationRequest, SiteAppEnvironmentLinkRequest,
};

use super::{body, round_trip};
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/error-issues",
            "/api/v1/error-issues?siteUuid=s-1&appEnvironmentId=env-1&state=open&codePath=src%2Fcases.rs&codeFunction=Case.close&traceId=t-1&sort=recent&limit=7&cursor=c-1&companySlug=acme",
            |c| {
                let query = ErrorIssueListQuery {
                    site_uuid: Some("s-1".to_owned()),
                    app_environment_id: Some("env-1".to_owned()),
                    state: Some(ErrorIssuesState::Open),
                    code_path: Some("src/cases.rs".to_owned()),
                    code_function: Some("Case.close".to_owned()),
                    trace_id: Some("t-1".to_owned()),
                    sort: Some(ErrorIssuesSort::Recent),
                    limit: Some(7),
                    cursor: Some("c-1".to_owned()),
                };
                drop(c.custd.list_error_issues(&query, Some("acme")))
            },
            round_trip::<ErrorIssueListResponse>,
        ),
        row(
            "admin-api GET /api/v1/error-issues/{issueUuid}",
            "/api/v1/error-issues/i-1?companySlug=acme",
            |c| drop(c.custd.get_error_issue("i-1", Some("acme"))),
            round_trip::<ErrorIssueDetail>,
        ),
        row(
            "admin-api POST /api/v1/error-issues/{issueUuid}/state",
            "/api/v1/error-issues/i-1/state?companySlug=acme",
            |c| {
                drop(c.custd.update_error_issue_state(
                    "i-1",
                    &body::<ErrorIssueStateRequest>(r#"{"state":"open"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<ErrorIssue>,
        ),
        row(
            "admin-api PUT /api/v1/sites/{siteUuid}/app-environment",
            "/api/v1/sites/s-1/app-environment?companySlug=acme",
            |c| {
                drop(c.custd.set_site_app_environment(
                    "s-1",
                    &body::<SiteAppEnvironmentLinkRequest>(r#"{"environmentId":"env-1"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<Site>,
        ),
        row(
            "admin-api GET /api/v1/sites/app-link-suggestions",
            "/api/v1/sites/app-link-suggestions?companySlug=acme",
            |c| drop(c.custd.list_site_app_link_suggestions(Some("acme"))),
            round_trip::<AppLinkSuggestionsResponse>,
        ),
        row(
            "admin-api PUT /api/v1/sites/{siteUuid}/error-message-capture",
            "/api/v1/sites/s-1/error-message-capture?companySlug=acme",
            |c| {
                drop(c.custd.set_site_error_message_capture(
                    "s-1",
                    &body::<ErrorMessageCaptureRequest>(r#"{"enabled":true}"#),
                    Some("acme"),
                ))
            },
            round_trip::<Site>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/server-error-site",
            "/api/v1/admin/environments/env-1/server-error-site?companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .ensure_environment_server_error_site("env-1", Some("acme")),
                )
            },
            round_trip::<ServerErrorSite>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/server-error-site/rotate-key",
            "/api/v1/admin/environments/env-1/server-error-site/rotate-key?companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .rotate_environment_server_error_site_key("env-1", Some("acme")),
                )
            },
            round_trip::<ServerErrorSiteKeyResponse>,
        ),
        row(
            "admin-api PUT /api/v1/admin/environments/{environmentId}/server-error-site/enabled",
            "/api/v1/admin/environments/env-1/server-error-site/enabled?companySlug=acme",
            |c| {
                drop(c.custd.set_environment_server_error_site_enabled(
                    "env-1",
                    &body::<ServerErrorSiteEnabledRequest>(r#"{"enabled":false}"#),
                    Some("acme"),
                ))
            },
            round_trip::<Site>,
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/alert-recipients",
            "/api/v1/admin/environments/env-1/alert-recipients?companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .get_environment_alert_recipients("env-1", Some("acme")),
                )
            },
            round_trip::<AppEnvironmentAlertDestination>,
        ),
        row(
            "admin-api PUT /api/v1/admin/environments/{environmentId}/alert-recipients",
            "/api/v1/admin/environments/env-1/alert-recipients?companySlug=acme",
            |c| {
                drop(c.custd.set_environment_alert_recipients(
                    "env-1",
                    &body::<SiteAlertDestinationRequest>(r#"{"memberUuids":["u-1"]}"#),
                    Some("acme"),
                ))
            },
            round_trip::<AppEnvironmentAlertDestination>,
        ),
        row(
            "admin-api PUT /api/v1/admin/environments/{environmentId}/error-message-capture",
            "/api/v1/admin/environments/env-1/error-message-capture?companySlug=acme",
            |c| {
                drop(c.custd.set_environment_error_message_capture(
                    "env-1",
                    &body::<ErrorMessageCaptureRequest>(r#"{"enabled":true}"#),
                    Some("acme"),
                ))
            },
            round_trip::<AppErrorMessageCaptureResponse>,
        ),
        row(
            "admin-api GET /api/v1/error-sourcemaps",
            "/api/v1/error-sourcemaps?siteUuid=s-1&releaseName=1.0.0&companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .list_error_source_maps(Some("s-1"), Some("1.0.0"), Some("acme")),
                )
            },
            round_trip::<ErrorSourceMapListResponse>,
        ),
        row(
            "admin-api POST /api/v1/error-sourcemaps",
            "/api/v1/error-sourcemaps?companySlug=acme",
            |c| {
                drop(c.custd.upload_error_source_map(
                    &body::<ErrorSourceMapUploadRequest>(
                        r#"{"artifactPath":"app.js.map","content":"{}","releaseName":"1.0.0","siteUuid":"s-1"}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<ErrorSourceMapSummary>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/error-sourcemaps/{sourceMapUuid}",
            "/api/v1/error-sourcemaps/sm-1?companySlug=acme",
            |c| drop(c.custd.delete_error_source_map("sm-1", Some("acme"))),
        ),
        row(
            "admin-api DELETE /api/v1/error-sourcemaps/releases",
            "/api/v1/error-sourcemaps/releases?siteUuid=s-1&releaseName=1.0.0&companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .delete_error_source_maps_by_release("s-1", "1.0.0", Some("acme")),
                )
            },
            round_trip::<ErrorSourceMapReleaseDeleteResponse>,
        ),
        row(
            "admin-api POST /api/v1/releases/commits",
            "/api/v1/releases/commits?companySlug=acme",
            |c| {
                drop(c.custd.upsert_release_commit(
                    &body::<ReleaseCommitRequest>(
                        r#"{"commitSha":"abc123","releaseName":"1.0.0","repository":"haakco/app"}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<ReleaseCommitSummary>,
        ),
        row(
            "admin-api GET /api/v1/error-issues/exports",
            "/api/v1/error-issues/exports?companySlug=acme",
            |c| drop(c.custd.list_error_issue_exports(Some("acme"))),
            round_trip::<ErrorIssueExportListResponse>,
        ),
        row(
            "admin-api POST /api/v1/error-issues/exports",
            "/api/v1/error-issues/exports?companySlug=acme",
            |c| {
                drop(c.custd.create_error_issue_export(
                    &body::<ErrorIssueExportRequest>(r#"{"format":"json"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<ErrorIssueExport>,
        ),
        row(
            "admin-api GET /api/v1/error-issues/exports/{exportUuid}",
            "/api/v1/error-issues/exports/exp-1?companySlug=acme",
            |c| drop(c.custd.get_error_issue_export("exp-1", Some("acme"))),
            round_trip::<ErrorIssueExport>,
        ),
        row(
            "admin-api GET /api/v1/error-issues/exports/{exportUuid}/download",
            "/api/v1/error-issues/exports/exp-1/download?companySlug=acme",
            |c| drop(c.custd.download_error_issue_export("exp-1", Some("acme"))),
            round_trip::<Option<Vec<ErrorIssueExportRow>>>,
        ),
        row(
            "admin-api GET /api/v1/sites/{siteUuid}/mobile-error-keys",
            "/api/v1/sites/s-1/mobile-error-keys?companySlug=acme",
            |c| drop(c.custd.list_site_mobile_error_keys("s-1", Some("acme"))),
            round_trip::<MobileErrorKeyListResponse>,
        ),
        row(
            "admin-api POST /api/v1/sites/{siteUuid}/mobile-error-keys",
            "/api/v1/sites/s-1/mobile-error-keys?companySlug=acme",
            |c| {
                drop(c.custd.create_site_mobile_error_key(
                    "s-1",
                    &body::<MobileErrorKeyCreateRequest>(r#"{"name":"iOS"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<MobileErrorKeyCreateResponse>,
        ),
        row(
            "admin-api POST /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}/rotate",
            "/api/v1/sites/s-1/mobile-error-keys/k-1/rotate?companySlug=acme",
            |c| {
                drop(c.custd.rotate_site_mobile_error_key(
                    "s-1",
                    "k-1",
                    &body::<MobileErrorKeyRotateRequest>(r#"{"overlapHours":24}"#),
                    Some("acme"),
                ))
            },
            round_trip::<MobileErrorKeyRotateResponse>,
        ),
        row(
            "admin-api PUT /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}/enabled",
            "/api/v1/sites/s-1/mobile-error-keys/k-1/enabled?companySlug=acme",
            |c| {
                drop(c.custd.set_site_mobile_error_key_enabled(
                    "s-1",
                    "k-1",
                    &body::<MobileErrorKeyEnabledRequest>(r#"{"enabled":false}"#),
                    Some("acme"),
                ))
            },
            round_trip::<MobileErrorKey>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}",
            "/api/v1/sites/s-1/mobile-error-keys/k-1?companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .revoke_site_mobile_error_key("s-1", "k-1", Some("acme")),
                )
            },
        ),
        row(
            "admin-api PUT /api/v1/sites/{siteUuid}/mobile-error-intake",
            "/api/v1/sites/s-1/mobile-error-intake?companySlug=acme",
            |c| {
                drop(c.custd.set_site_mobile_error_intake_enabled(
                    "s-1",
                    &body::<MobileErrorIntakeRequest>(r#"{"enabled":false}"#),
                    Some("acme"),
                ))
            },
            round_trip::<MobileErrorIntakeResponse>,
        ),
        row(
            "admin-api GET /api/v1/releases/retention-horizon",
            "/api/v1/releases/retention-horizon?companySlug=acme",
            |c| drop(c.custd.get_release_retention_horizon(Some("acme"))),
            round_trip::<ReleaseRetentionHorizon>,
        ),
    ]
}
