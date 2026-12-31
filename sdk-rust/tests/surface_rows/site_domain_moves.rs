use custd_sdk::{
    ExtendSiteDomainMoveRequest, SiteDomainMove, SiteDomainMoveList, SiteRegistrationHistory,
    StartSiteDomainMoveRequest,
};

use super::{body, round_trip};
use crate::surface_conformance::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/moves",
            "/api/v1/site-domains/d-1/moves?companySlug=acme",
            |c| drop(c.custd.list_site_domain_moves("d-1", Some("acme"))),
            round_trip::<SiteDomainMoveList>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/moves",
            "/api/v1/site-domains/d-1/moves?companySlug=acme",
            |c| {
                drop(c.custd.start_site_domain_move(
                    "d-1",
                    &body::<StartSiteDomainMoveRequest>(
                        r#"{"direction":"move_in","expectedRecords":[]}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<SiteDomainMove>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/moves/{moveUuid}",
            "/api/v1/site-domains/d-1/moves/m-1?companySlug=acme",
            |c| drop(c.custd.get_site_domain_move("d-1", "m-1", Some("acme"))),
            round_trip::<SiteDomainMove>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/moves/{moveUuid}/extend",
            "/api/v1/site-domains/d-1/moves/m-1/extend?companySlug=acme",
            |c| {
                drop(c.custd.extend_site_domain_move(
                    "d-1",
                    "m-1",
                    &ExtendSiteDomainMoveRequest { add_hours: 24 },
                    Some("acme"),
                ))
            },
            round_trip::<SiteDomainMove>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/moves/{moveUuid}/cancel",
            "/api/v1/site-domains/d-1/moves/m-1/cancel?companySlug=acme",
            |c| drop(c.custd.cancel_site_domain_move("d-1", "m-1", Some("acme"))),
            round_trip::<SiteDomainMove>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/registration-history",
            "/api/v1/site-domains/d-1/registration-history?companySlug=acme",
            |c| drop(c.custd.get_site_registration_history("d-1", Some("acme"))),
            round_trip::<SiteRegistrationHistory>,
        ),
    ]
}
