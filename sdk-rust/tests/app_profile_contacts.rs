//! Self-service email and phone contact-point routes and DTOs on `CustdClient`.

mod support;

use custd_sdk::{
    AddContactEmailRequest, AddContactPhoneRequest, CONTACT_POINT_KIND_EMAIL,
    CONTACT_POINT_KIND_PHONE, ConfirmContactVerificationRequest, ContactPointList, CustdClient,
};
use serde_json::json;
use support::{FakeServer, answer};

#[test]
fn self_service_contact_points_round_trip_and_redacts_code() {
    let email_json = json!({
        "id": "email-1",
        "email": "ada@example.com",
        "isPrimary": true,
        "verified": true,
        "createdAt": "2026-11-20T06:00:00Z",
        "updatedAt": "2026-11-20T06:00:00Z"
    });
    let phone_json = json!({
        "id": "phone-1",
        "e164": "+27821234567",
        "epp": "+27.821234567",
        "international": "+27 82 123 4567",
        "national": "082 123 4567",
        "numberType": "mobile",
        "isPrimary": true,
        "verified": false,
        "createdAt": "2026-11-20T06:00:00Z",
        "updatedAt": "2026-11-20T06:00:00Z"
    });
    let list_json = json!({
        "emails": [email_json],
        "phones": null,
        "defaultPhoneRegion": "ZA"
    });
    let email_challenge_json = json!({
        "contactKind": CONTACT_POINT_KIND_EMAIL,
        "linkId": "email-1",
        "destination": "a***@example.com",
        "expiresAt": "2026-11-20T06:15:00Z",
        "lastSentAt": "2026-11-20T06:00:00Z"
    });
    let phone_challenge_json = json!({
        "contactKind": CONTACT_POINT_KIND_PHONE,
        "linkId": "phone-1",
        "destination": "+27 *** 4567",
        "expiresAt": "2026-11-20T06:15:00Z",
        "lastSentAt": "2026-11-20T06:00:00Z"
    });

    let server = FakeServer::start(vec![
        answer(200, &list_json.to_string()),
        answer(201, &email_json.to_string()),
        answer(200, &email_json.to_string()),
        answer(200, &email_challenge_json.to_string()),
        answer(200, &email_json.to_string()),
        answer(200, &list_json.to_string()),
        answer(201, &phone_json.to_string()),
        answer(200, &phone_json.to_string()),
        answer(200, &phone_challenge_json.to_string()),
        answer(200, &phone_json.to_string()),
        answer(200, &list_json.to_string()),
    ]);

    let client = CustdClient::new(&server.base_url, "app-user-token");

    let listed: ContactPointList = client.list_current_app_profile_contacts().unwrap();
    assert_eq!(listed.default_phone_region.as_deref(), Some("ZA"));
    assert_eq!(listed.emails.len(), 1);
    assert!(listed.phones.is_empty());

    let added_email = client
        .add_current_app_profile_email(&AddContactEmailRequest {
            email: "ada@example.com".to_owned(),
        })
        .unwrap();
    assert_eq!(added_email.email, "ada@example.com");

    assert!(
        client
            .promote_current_app_profile_email("email-1")
            .unwrap()
            .is_primary
    );

    let email_challenge = client
        .start_current_app_profile_email_verification("email-1")
        .unwrap();
    assert_eq!(email_challenge.contact_kind, CONTACT_POINT_KIND_EMAIL);

    let confirm_req = ConfirmContactVerificationRequest {
        code: "123456".to_owned(),
    };
    assert!(!format!("{confirm_req:?}").contains("123456"));
    let confirmed = client
        .confirm_current_app_profile_email_verification("email-1", &confirm_req)
        .unwrap();
    assert!(confirmed.verified);

    assert_eq!(
        client
            .remove_current_app_profile_email("email-1")
            .unwrap()
            .emails
            .len(),
        1
    );

    let added_phone = client
        .add_current_app_profile_phone(&AddContactPhoneRequest {
            phone: "082 123 4567".to_owned(),
            region: Some("ZA".to_owned()),
        })
        .unwrap();
    assert_eq!(added_phone.epp.as_deref(), Some("+27.821234567"));

    assert_eq!(
        client
            .promote_current_app_profile_phone("phone-1")
            .unwrap()
            .e164,
        "+27821234567"
    );

    let phone_challenge = client
        .start_current_app_profile_phone_verification("phone-1")
        .unwrap();
    assert_eq!(phone_challenge.contact_kind, CONTACT_POINT_KIND_PHONE);

    assert_eq!(
        client
            .confirm_current_app_profile_phone_verification("phone-1", &confirm_req)
            .unwrap()
            .e164,
        "+27821234567"
    );

    let after_remove = client.remove_current_app_profile_phone("phone-1").unwrap();
    assert!(after_remove.phones.is_empty());

    let recorded: Vec<(String, String)> = (0..11)
        .map(|_| {
            let req = server.next();
            assert_eq!(req.header("authorization"), Some("Bearer app-user-token"));
            (format!("{} {}", req.method, req.target), req.body)
        })
        .collect();
    assert_eq!(
        recorded
            .iter()
            .map(|(line, _)| line.as_str())
            .collect::<Vec<_>>(),
        vec![
            "GET /api/v1/app/profile/contacts",
            "POST /api/v1/app/profile/contacts/emails",
            "POST /api/v1/app/profile/contacts/emails/email-1/primary",
            "POST /api/v1/app/profile/contacts/emails/email-1/verify",
            "POST /api/v1/app/profile/contacts/emails/email-1/verify/confirm",
            "DELETE /api/v1/app/profile/contacts/emails/email-1",
            "POST /api/v1/app/profile/contacts/phones",
            "POST /api/v1/app/profile/contacts/phones/phone-1/primary",
            "POST /api/v1/app/profile/contacts/phones/phone-1/verify",
            "POST /api/v1/app/profile/contacts/phones/phone-1/verify/confirm",
            "DELETE /api/v1/app/profile/contacts/phones/phone-1",
        ]
    );
    assert!(recorded[1].1.contains("ada@example.com"));
    assert!(recorded[4].1.contains("123456"));
    assert!(recorded[6].1.contains("082 123 4567"));
    assert!(recorded[9].1.contains("123456"));
}
