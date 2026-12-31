use custd_sdk::{
    Site, SiteCreateRequest, SiteCreateResponse, SiteListResponse, SiteUpdateRequest,
    SiteWriteKeyResponse, TraceKey, TraceKeyCreateRequest, TraceKeyCreateResponse,
    TraceKeyEnabledRequest, TraceKeyListResponse, TraceKeyRotateRequest, TraceKeyRotateResponse,
};

use super::{body, round_trip};
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/sites/{siteUuid}/trace-keys",
            "/api/v1/sites/s-1/trace-keys?companySlug=acme",
            |c| drop(c.custd.list_site_trace_keys("s-1", Some("acme"))),
            round_trip::<TraceKeyListResponse>,
        ),
        row(
            "admin-api POST /api/v1/sites/{siteUuid}/trace-keys",
            "/api/v1/sites/s-1/trace-keys?companySlug=acme",
            |c| {
                drop(c.custd.create_site_trace_key(
                    "s-1",
                    &body::<TraceKeyCreateRequest>(r#"{"signals":["metrics"]}"#),
                    Some("acme"),
                ))
            },
            round_trip::<TraceKeyCreateResponse>,
        ),
        row(
            "admin-api POST /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}/rotate",
            "/api/v1/sites/s-1/trace-keys/k-1/rotate?companySlug=acme",
            |c| {
                drop(c.custd.rotate_site_trace_key(
                    "s-1",
                    "k-1",
                    &body::<TraceKeyRotateRequest>(r#"{"overlapHours":24}"#),
                    Some("acme"),
                ))
            },
            round_trip::<TraceKeyRotateResponse>,
        ),
        row(
            "admin-api PUT /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}/enabled",
            "/api/v1/sites/s-1/trace-keys/k-1/enabled?companySlug=acme",
            |c| {
                drop(c.custd.set_site_trace_key_enabled(
                    "s-1",
                    "k-1",
                    &body::<TraceKeyEnabledRequest>(r#"{"enabled":false}"#),
                    Some("acme"),
                ))
            },
            round_trip::<TraceKey>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}",
            "/api/v1/sites/s-1/trace-keys/k-1?companySlug=acme",
            |c| drop(c.custd.revoke_site_trace_key("s-1", "k-1", Some("acme"))),
        ),
        row(
            "admin-api GET /api/v1/admin/sites",
            "/api/v1/admin/sites?companySlug=acme",
            |c| drop(c.custd.list_sites(Some("acme"))),
            round_trip::<SiteListResponse>,
        ),
        row(
            "admin-api POST /api/v1/admin/sites",
            "/api/v1/admin/sites",
            |c| {
                drop(c.custd.create_site(&body::<SiteCreateRequest>(r#"{"allowedOrigins":[],"companySlug":"x","environment":"x","identityMode":"x","ingestTarget":{"resourceUuid":"x","scopeUuid":"x"},"name":"x"}"#)))
            },
            round_trip::<SiteCreateResponse>,
        ),
        row(
            "admin-api GET /api/v1/admin/sites/{siteUuid}",
            "/api/v1/admin/sites/s-1",
            |c| drop(c.custd.get_site("s-1")),
            round_trip::<Site>,
        ),
        row(
            "admin-api PATCH /api/v1/admin/sites/{siteUuid}",
            "/api/v1/admin/sites/s-1",
            |c| {
                drop(c.custd.update_site(
                    "s-1",
                    &body::<SiteUpdateRequest>(
                        r#"{"allowedOrigins":[],"environment":"x","identityMode":"cookieless"}"#,
                    ),
                ))
            },
            round_trip::<Site>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/sites/{siteUuid}",
            "/api/v1/admin/sites/s-1",
            |c| drop(c.custd.delete_site("s-1")),
        ),
        row(
            "admin-api POST /api/v1/admin/sites/{siteUuid}/rotate-write-key",
            "/api/v1/admin/sites/s-1/rotate-write-key",
            |c| drop(c.custd.rotate_site_write_key("s-1")),
            round_trip::<SiteWriteKeyResponse>,
        ),
    ]
}
