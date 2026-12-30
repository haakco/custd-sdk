use custd_sdk::{CompanyDomain, CompanyDomainCreateRequest, CompanyDomainList, DomainTakeover};

use super::{body, round_trip};
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/domains",
            "/api/v1/domains?companySlug=acme",
            |c| drop(c.custd.list_company_domains(Some("acme"))),
            round_trip::<CompanyDomainList>,
        ),
        row(
            "admin-api POST /api/v1/domains",
            "/api/v1/domains?companySlug=acme",
            |c| {
                drop(c.custd.add_company_domain(
                    &body::<CompanyDomainCreateRequest>(r#"{"name":"example.com"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<CompanyDomain>,
        ),
        row(
            "admin-api GET /api/v1/domains/{domainUuid}",
            "/api/v1/domains/u-1?companySlug=acme",
            |c| drop(c.custd.get_company_domain("u-1", Some("acme"))),
            round_trip::<CompanyDomain>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/domains/{domainUuid}",
            "/api/v1/domains/u-1?companySlug=acme",
            |c| drop(c.custd.remove_company_domain("u-1", Some("acme"))),
        ),
        row(
            "admin-api POST /api/v1/domains/{domainUuid}/check",
            "/api/v1/domains/u-1/check?companySlug=acme",
            |c| drop(c.custd.check_company_domain("u-1", Some("acme"))),
            round_trip::<CompanyDomain>,
        ),
        row(
            "admin-api POST /api/v1/domains/{domainUuid}/approval",
            "/api/v1/domains/u-1/approval?companySlug=acme",
            |c| drop(c.custd.approve_company_domain("u-1", Some("acme"))),
            round_trip::<CompanyDomain>,
        ),
        row(
            "admin-api DELETE /api/v1/domains/{domainUuid}/approval",
            "/api/v1/domains/u-1/approval?companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .withdraw_company_domain_approval("u-1", Some("acme")),
                )
            },
            round_trip::<CompanyDomain>,
        ),
        row(
            "admin-api GET /api/v1/domains/{domainUuid}/take-over",
            "/api/v1/domains/u-1/take-over?companySlug=acme",
            |c| drop(c.custd.preview_company_domain_takeover("u-1", Some("acme"))),
            round_trip::<DomainTakeover>,
        ),
        row(
            "admin-api POST /api/v1/domains/{domainUuid}/take-over",
            "/api/v1/domains/u-1/take-over?companySlug=acme",
            |c| drop(c.custd.take_over_company_domain("u-1", Some("acme"))),
            round_trip::<DomainTakeover>,
        ),
    ]
}
