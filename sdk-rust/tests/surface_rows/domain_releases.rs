use custd_sdk::{DomainHolderList, DomainRelease, DomainReleaseRequest};

use super::{body, round_trip};
use crate::surface_conformance::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/admin/domain-holders",
            "/api/v1/admin/domain-holders?name=www.example.com",
            |c| drop(c.custd.list_domain_holders("www.example.com")),
            round_trip::<DomainHolderList>,
        ),
        row(
            "admin-api POST /api/v1/admin/domain-releases",
            "/api/v1/admin/domain-releases",
            |c| {
                drop(c.custd.release_domain(&body::<DomainReleaseRequest>(
                    r#"{"name":"www.example.com","companySlug":"acme","reason":"r"}"#,
                )))
            },
            round_trip::<DomainRelease>,
        ),
    ]
}
