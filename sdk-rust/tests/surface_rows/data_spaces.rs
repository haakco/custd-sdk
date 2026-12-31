use custd_sdk::{
    CustomerDataRetention, CustomerDataRetentionRequest, DataSpace, DataSpaceCreateRequest,
    DataSpaceErasure, DataSpaceListResponse, DataSpacePrivacyErasureRequest,
    DataSpaceSigningStatus, DataSpaceSiteAdoption, DataSpaceSiteCheckList, DataSpaceUsageSummary,
    PrivacyErasureResponse, ProducerReservation, ProducerReservationClaimRequest,
    ProducerReservationCreateRequest, ProducerReservationListResponse,
};

use super::{body, round_trip};
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/data-spaces",
            "/api/v1/data-spaces?parentCompanySlug=p-1",
            |c| drop(c.custd.list_data_spaces(Some("p-1"))),
            round_trip::<DataSpaceListResponse>,
        ),
        row(
            "admin-api POST /api/v1/data-spaces",
            "/api/v1/data-spaces?parentCompanySlug=p-1",
            |c| {
                drop(c.custd.create_data_space(
                    Some("p-1"),
                    &body::<DataSpaceCreateRequest>(r#"{"companyName":"x","slug":"x"}"#),
                ))
            },
            round_trip::<DataSpace>,
        ),
        row(
            "admin-api GET /api/v1/data-spaces/site-checks",
            "/api/v1/data-spaces/site-checks?parentCompanySlug=p-1&cursor=c-1&limit=50",
            |c| {
                drop(
                    c.custd
                        .list_data_space_site_checks(Some("p-1"), Some("c-1"), Some(50)),
                )
            },
            round_trip::<DataSpaceSiteCheckList>,
        ),
        row(
            "admin-api GET /api/v1/data-spaces/usage",
            "/api/v1/data-spaces/usage?parentCompanySlug=p-1",
            |c| drop(c.custd.get_data_space_usage(Some("p-1"))),
            round_trip::<DataSpaceUsageSummary>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/data-spaces/{slug}",
            "/api/v1/data-spaces/s-1?parentCompanySlug=p-1",
            |c| drop(c.custd.revoke_data_space("s-1", Some("p-1"))),
        ),
        row(
            "admin-api POST /api/v1/data-spaces/{slug}/erasure",
            "/api/v1/data-spaces/s-1/erasure?parentCompanySlug=p-1",
            |c| drop(c.custd.erase_data_space("s-1", Some("p-1"))),
            round_trip::<DataSpaceErasure>,
        ),
        row(
            "admin-api GET /api/v1/data-spaces/{slug}/erasure",
            "/api/v1/data-spaces/s-1/erasure?parentCompanySlug=p-1",
            |c| drop(c.custd.get_data_space_erasure("s-1", Some("p-1"))),
            round_trip::<DataSpaceErasure>,
        ),
        row(
            "admin-api GET /api/v1/data-spaces/{slug}/retention",
            "/api/v1/data-spaces/s-1/retention?parentCompanySlug=p-1",
            |c| drop(c.custd.get_data_space_retention("s-1", Some("p-1"))),
            round_trip::<CustomerDataRetention>,
        ),
        row(
            "admin-api PUT /api/v1/data-spaces/{slug}/retention",
            "/api/v1/data-spaces/s-1/retention?parentCompanySlug=p-1",
            |c| {
                drop(c.custd.set_data_space_retention(
                    "s-1",
                    &body::<CustomerDataRetentionRequest>(
                        r#"{"keepUntilDeleted":true,"maxAgeSeconds":1}"#,
                    ),
                    Some("p-1"),
                ))
            },
            round_trip::<CustomerDataRetention>,
        ),
        row(
            "admin-api POST /api/v1/data-spaces/{slug}/privacy-erasures",
            "/api/v1/data-spaces/s-1/privacy-erasures?parentCompanySlug=p-1",
            |c| {
                drop(c.custd.create_data_space_privacy_erasure("s-1", &body::<DataSpacePrivacyErasureRequest>(r#"{"selector":{"type":"eventUuid"},"reason":"x","forceNow":true,"redactionId":"x"}"#), Some("p-1")))
            },
            round_trip::<PrivacyErasureResponse>,
        ),
        row(
            "admin-api GET /api/v1/data-spaces/{slug}/privacy-erasures/{requestUuid}",
            "/api/v1/data-spaces/s-1/privacy-erasures/r-1?parentCompanySlug=p-1",
            |c| {
                drop(
                    c.custd
                        .get_data_space_privacy_erasure("s-1", "r-1", Some("p-1")),
                )
            },
            round_trip::<PrivacyErasureResponse>,
        ),
        row(
            "admin-api GET /api/v1/data-spaces/{slug}/signing-status",
            "/api/v1/data-spaces/s-1/signing-status?parentCompanySlug=p-1",
            |c| drop(c.custd.get_data_space_signing_status("s-1", Some("p-1"))),
            round_trip::<DataSpaceSigningStatus>,
        ),
        row(
            "admin-api POST /api/v1/data-spaces/{slug}/sites/{siteUuid}/adopt",
            "/api/v1/data-spaces/s-1/sites/u-1/adopt?parentCompanySlug=p-1",
            |c| drop(c.custd.adopt_data_space_site("s-1", "u-1", Some("p-1"))),
            round_trip::<DataSpaceSiteAdoption>,
        ),
        row(
            "admin-api GET /api/v1/data-spaces/{slug}/producer-reservations",
            "/api/v1/data-spaces/s-1/producer-reservations?parentCompanySlug=p-1",
            |c| drop(c.custd.list_producer_reservations("s-1", Some("p-1"))),
            round_trip::<ProducerReservationListResponse>,
        ),
        row(
            "admin-api POST /api/v1/data-spaces/{slug}/producer-reservations",
            "/api/v1/data-spaces/s-1/producer-reservations?parentCompanySlug=p-1",
            |c| {
                drop(c.custd.reserve_producer_reservation(
                    "s-1",
                    Some("p-1"),
                    &body::<ProducerReservationCreateRequest>(
                        r#"{"producerSlug":"x","ttlSeconds":1}"#,
                    ),
                ))
            },
            round_trip::<ProducerReservation>,
        ),
        row(
            "admin-api POST /api/v1/data-spaces/{slug}/producer-reservations/{producerSlug}/claim",
            "/api/v1/data-spaces/s-1/producer-reservations/p-1/claim?parentCompanySlug=p-1",
            |c| {
                drop(c.custd.claim_producer_reservation(
                    "s-1",
                    "p-1",
                    Some("p-1"),
                    &body::<ProducerReservationClaimRequest>(r#"{"claimedByClientId":"x"}"#),
                ))
            },
            round_trip::<ProducerReservation>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/data-spaces/{slug}/producer-reservations/{producerSlug}",
            "/api/v1/data-spaces/s-1/producer-reservations/p-1?parentCompanySlug=p-1",
            |c| {
                drop(
                    c.custd
                        .release_producer_reservation("s-1", "p-1", Some("p-1")),
                )
            },
        ),
    ]
}
