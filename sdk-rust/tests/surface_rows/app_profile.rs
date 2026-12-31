use custd_sdk::{ApplicationProfileValuesRequest, CurrentApplicationProfile};

use super::{body, round_trip};
use crate::surface_conformance::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "identity-api GET /api/v1/app/profile",
            "/api/v1/app/profile",
            |c| drop(c.custd.get_current_app_profile()),
            round_trip::<CurrentApplicationProfile>,
        ),
        row(
            "identity-api PATCH /api/v1/app/profile",
            "/api/v1/app/profile",
            |c| {
                drop(
                    c.custd
                        .update_current_app_profile(&body::<ApplicationProfileValuesRequest>(
                            r#"{"values":[]}"#,
                        )),
                )
            },
            round_trip::<CurrentApplicationProfile>,
        ),
        row(
            "identity-api POST /api/v1/app/profile",
            "/api/v1/app/profile",
            |c| {
                drop(c.custd.initialize_current_app_profile(
                    &body::<ApplicationProfileValuesRequest>(r#"{"values":[]}"#),
                ))
            },
            round_trip::<CurrentApplicationProfile>,
        ),
        row(
            "identity-api DELETE /api/v1/app/profile/photo",
            "/api/v1/app/profile/photo",
            |c| drop(c.custd.remove_current_app_profile_photo()),
            round_trip::<CurrentApplicationProfile>,
        ),
    ]
}
