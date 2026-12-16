use custd_sdk::{CompanyDomain, CompanyDomainCreateRequest, CompanyDomainList, DomainTakeover};

use super::{body, round_trip};
use crate::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/domains",
            "/api/v1/domains",
            |c| drop(c.custd.list_company_domains(None)),
            round_trip::<CompanyDomainList>,
        ),
        row(
            "admin-api POST /api/v1/domains",
            "/api/v1/domains",
            |c| {
                drop(c.custd.add_company_domain(
                    &body::<CompanyDomainCreateRequest>(r#"{"name":"example.com"}"#),
                    None,
                ))
            },
            round_trip::<CompanyDomain>,
        ),
        row(
            "admin-api GET /api/v1/domains/{domainUuid}",
            "/api/v1/domains/u-1",
            |c| drop(c.custd.get_company_domain("u-1", None)),
            round_trip::<CompanyDomain>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/domains/{domainUuid}",
            "/api/v1/domains/u-1",
            |c| drop(c.custd.remove_company_domain("u-1", None)),
        ),
        row(
            "admin-api POST /api/v1/domains/{domainUuid}/check",
            "/api/v1/domains/u-1/check",
            |c| drop(c.custd.check_company_domain("u-1", None)),
            round_trip::<CompanyDomain>,
        ),
        row(
            "admin-api POST /api/v1/domains/{domainUuid}/approval",
            "/api/v1/domains/u-1/approval",
            |c| drop(c.custd.approve_company_domain("u-1", None)),
            round_trip::<CompanyDomain>,
        ),
        row(
            "admin-api DELETE /api/v1/domains/{domainUuid}/approval",
            "/api/v1/domains/u-1/approval",
            |c| drop(c.custd.withdraw_company_domain_approval("u-1", None)),
            round_trip::<CompanyDomain>,
        ),
        row(
            "admin-api GET /api/v1/domains/{domainUuid}/take-over",
            "/api/v1/domains/u-1/take-over",
            |c| drop(c.custd.preview_company_domain_takeover("u-1", None)),
            round_trip::<DomainTakeover>,
        ),
        row(
            "admin-api POST /api/v1/domains/{domainUuid}/take-over",
            "/api/v1/domains/u-1/take-over",
            |c| drop(c.custd.take_over_company_domain("u-1", None)),
            round_trip::<DomainTakeover>,
        ),
    ]
}
