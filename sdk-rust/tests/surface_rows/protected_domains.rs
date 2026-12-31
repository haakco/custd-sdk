use custd_sdk::{
    ProtectedDomain, ProtectedDomainAddRequest, ProtectedDomainException,
    ProtectedDomainExceptionList, ProtectedDomainExceptionListQuery,
    ProtectedDomainExceptionRequest, ProtectedDomainExport, ProtectedDomainHeldNameList,
    ProtectedDomainList, ProtectedDomainListQuery, ProtectedDomainSyncAddRequest,
    ProtectedDomainSyncRemoveRequest,
};

use super::{body, round_trip};
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/admin/protected-domains",
            "/api/v1/admin/protected-domains?search=a&source=ranking&limit=1&offset=1",
            |c| {
                drop(c.custd.list_protected_domains(&ProtectedDomainListQuery {
                    search: Some("a".to_owned()),
                    source: Some("ranking".to_owned()),
                    limit: Some(1),
                    offset: Some(1),
                }))
            },
            round_trip::<ProtectedDomainList>,
        ),
        row(
            "admin-api POST /api/v1/admin/protected-domains",
            "/api/v1/admin/protected-domains",
            |c| {
                drop(
                    c.custd
                        .add_protected_domain(&body::<ProtectedDomainAddRequest>(
                            r#"{"name":"x","reason":"x"}"#,
                        )),
                )
            },
            round_trip::<ProtectedDomain>,
        ),
        row(
            "admin-api GET /api/v1/admin/protected-domains/held",
            "/api/v1/admin/protected-domains/held",
            |c| drop(c.custd.list_protected_domain_held_names()),
            round_trip::<ProtectedDomainHeldNameList>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/protected-domains/{uuid}",
            "/api/v1/admin/protected-domains/u-1",
            |c| drop(c.custd.remove_protected_domain("u-1", "r")),
        ),
        row(
            "admin-api GET /api/v1/admin/protected-domain-exceptions",
            "/api/v1/admin/protected-domain-exceptions?search=a&limit=1&offset=1",
            |c| {
                drop(
                    c.custd
                        .list_protected_domain_exceptions(&ProtectedDomainExceptionListQuery {
                            search: Some("a".to_owned()),
                            limit: Some(1),
                            offset: Some(1),
                        }),
                )
            },
            round_trip::<ProtectedDomainExceptionList>,
        ),
        row(
            "admin-api POST /api/v1/admin/protected-domain-exceptions",
            "/api/v1/admin/protected-domain-exceptions",
            |c| {
                drop(c.custd.allow_protected_domain_exception(&body::<
                    ProtectedDomainExceptionRequest,
                >(
                    r#"{"companySlug":"x","name":"x","reason":"x"}"#,
                )))
            },
            round_trip::<ProtectedDomainException>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/protected-domain-exceptions/{uuid}",
            "/api/v1/admin/protected-domain-exceptions/u-1",
            |c| drop(c.custd.withdraw_protected_domain_exception("u-1", "r")),
        ),
        row(
            "admin-api GET /api/v1/protected-domains/export",
            "/api/v1/protected-domains/export",
            |c| drop(c.custd.export_protected_domains(None)),
            round_trip::<ProtectedDomainExport>,
        ),
        row(
            "admin-api POST /api/v1/protected-domains",
            "/api/v1/protected-domains",
            |c| {
                drop(
                    c.custd
                        .sync_add_protected_domain(&body::<ProtectedDomainSyncAddRequest>(
                            r#"{"name":"x","reason":"x","staffReference":"x"}"#,
                        )),
                )
            },
            round_trip::<ProtectedDomain>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/protected-domains/{name}",
            "/api/v1/protected-domains/absa.co.za",
            |c| {
                drop(c.custd.sync_remove_protected_domain(
                    "absa.co.za",
                    &body::<ProtectedDomainSyncRemoveRequest>(
                        r#"{"reason":"x","staffReference":"x"}"#,
                    ),
                ))
            },
        ),
    ]
}
