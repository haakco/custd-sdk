use custd_sdk::{
    AddContactEmailRequest, AddContactPhoneRequest, ApplicationProfileValuesRequest,
    ConfirmContactVerificationRequest, ContactEmailPoint, ContactPhonePoint, ContactPointList,
    ContactVerificationChallengeResponse, CurrentApplicationProfile,
};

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
        row(
            "identity-api GET /api/v1/app/profile/contacts",
            "/api/v1/app/profile/contacts",
            |c| drop(c.custd.list_current_app_profile_contacts()),
            round_trip::<ContactPointList>,
        ),
        row(
            "identity-api POST /api/v1/app/profile/contacts/emails",
            "/api/v1/app/profile/contacts/emails",
            |c| {
                drop(
                    c.custd
                        .add_current_app_profile_email(&body::<AddContactEmailRequest>(
                            r#"{"email":"a@example.com"}"#,
                        )),
                )
            },
            round_trip::<ContactEmailPoint>,
        ),
        row(
            "identity-api DELETE /api/v1/app/profile/contacts/emails/{linkId}",
            "/api/v1/app/profile/contacts/emails/l-1",
            |c| drop(c.custd.remove_current_app_profile_email("l-1")),
            round_trip::<ContactPointList>,
        ),
        row(
            "identity-api POST /api/v1/app/profile/contacts/emails/{linkId}/primary",
            "/api/v1/app/profile/contacts/emails/l-1/primary",
            |c| drop(c.custd.promote_current_app_profile_email("l-1")),
            round_trip::<ContactEmailPoint>,
        ),
        row(
            "identity-api POST /api/v1/app/profile/contacts/emails/{linkId}/verify",
            "/api/v1/app/profile/contacts/emails/l-1/verify",
            |c| drop(c.custd.start_current_app_profile_email_verification("l-1")),
            round_trip::<ContactVerificationChallengeResponse>,
        ),
        row(
            "identity-api POST /api/v1/app/profile/contacts/emails/{linkId}/verify/confirm",
            "/api/v1/app/profile/contacts/emails/l-1/verify/confirm",
            |c| {
                drop(c.custd.confirm_current_app_profile_email_verification(
                    "l-1",
                    &body::<ConfirmContactVerificationRequest>(r#"{"code":"123456"}"#),
                ))
            },
            round_trip::<ContactEmailPoint>,
        ),
        row(
            "identity-api POST /api/v1/app/profile/contacts/phones",
            "/api/v1/app/profile/contacts/phones",
            |c| {
                drop(
                    c.custd
                        .add_current_app_profile_phone(&body::<AddContactPhoneRequest>(
                            r#"{"phone":"+27821234567","region":"ZA"}"#,
                        )),
                )
            },
            round_trip::<ContactPhonePoint>,
        ),
        row(
            "identity-api DELETE /api/v1/app/profile/contacts/phones/{linkId}",
            "/api/v1/app/profile/contacts/phones/l-1",
            |c| drop(c.custd.remove_current_app_profile_phone("l-1")),
            round_trip::<ContactPointList>,
        ),
        row(
            "identity-api POST /api/v1/app/profile/contacts/phones/{linkId}/primary",
            "/api/v1/app/profile/contacts/phones/l-1/primary",
            |c| drop(c.custd.promote_current_app_profile_phone("l-1")),
            round_trip::<ContactPhonePoint>,
        ),
        row(
            "identity-api POST /api/v1/app/profile/contacts/phones/{linkId}/verify",
            "/api/v1/app/profile/contacts/phones/l-1/verify",
            |c| drop(c.custd.start_current_app_profile_phone_verification("l-1")),
            round_trip::<ContactVerificationChallengeResponse>,
        ),
        row(
            "identity-api POST /api/v1/app/profile/contacts/phones/{linkId}/verify/confirm",
            "/api/v1/app/profile/contacts/phones/l-1/verify/confirm",
            |c| {
                drop(c.custd.confirm_current_app_profile_phone_verification(
                    "l-1",
                    &body::<ConfirmContactVerificationRequest>(r#"{"code":"123456"}"#),
                ))
            },
            round_trip::<ContactPhonePoint>,
        ),
    ]
}
