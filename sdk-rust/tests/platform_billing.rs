//! Billing and audit fields for platform staff who act for a company.

mod support;

use custd_sdk::{
    AuditEventOutcome, AuditEventQuery, CustdClient, PartnerProductTermsPageRequest,
    PartnerReferralPageRequest, SellerInvoiceListRequest, StorefrontInvoiceBuyer,
    UsageConsentBasis, UsageInvoiceOptIn,
};
use serde_json::{Value, json};
use support::{Answer, FakeServer, answer};

const PERSON: &str = "0198a3b2-0000-7000-8000-000000000011";
const PURCHASE: &str = include_str!("../../contract-fixtures/storefront-purchase.json");

fn fixture(name: &str) -> Value {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../contract-fixtures/storefront-platform-billing.json"
    ))
    .unwrap();
    fixture[name].clone()
}

fn billing(name: &str) -> Answer {
    answer(200, &fixture(name).to_string())
}

/// The issued usage answer, with the invoice fields Custd always sends and the fixture leaves out.
fn issued_usage() -> Answer {
    let mut answered = fixture("issuedUsage");
    let scope = answered["usage"]["line"]["scope"].clone();
    let invoice = answered["invoice"].as_object_mut().unwrap();
    invoice.insert("businessTimeZone".to_owned(), json!("Africa/Johannesburg"));
    invoice.insert("scope".to_owned(), scope);
    invoice.insert("sellerName".to_owned(), json!("Custd"));
    invoice.insert(
        "billTo".to_owned(),
        json!({"companyUuid": "0198a3b2-0000-7000-8000-000000000010", "name": "Acme", "email": "accounts@example.com"}),
    );
    answer(200, &answered.to_string())
}

fn buyer() -> StorefrontInvoiceBuyer {
    StorefrontInvoiceBuyer {
        buyer_email: "accounts@example.com".to_owned(),
    }
}

fn sent_body(server: &FakeServer) -> Value {
    serde_json::from_str(&server.next().body).unwrap()
}

#[test]
fn acting_company_keeps_the_calls_own_query() {
    let server = FakeServer::start(vec![answer(200, r#"{"invoices":[]}"#)]);
    let client = CustdClient::new(&server.base_url, "t").with_acting_company("acme");
    let request = SellerInvoiceListRequest {
        storefront: "shop".to_owned(),
        before: Some("previous".to_owned()),
    };
    client.list_seller_invoices(&request).unwrap();
    let received = server.next();
    assert_eq!(received.method, "GET");
    assert_eq!(
        received.target,
        "/api/v1/billing/storefronts/shop/invoices?before=previous&companySlug=acme"
    );
    assert_eq!(received.header("x-custd-effective-company"), None);
}

#[test]
fn invoices_name_the_buyer_address_only_when_given() {
    let server = FakeServer::start(vec![
        answer(200, PURCHASE),
        answer(200, PURCHASE),
        answer(200, PURCHASE),
        issued_usage(),
    ]);
    let client = CustdClient::new(&server.base_url, "t");
    client
        .checkout_storefront_quote("shop", "quote", None)
        .unwrap();
    client
        .checkout_storefront_quote("shop", "quote", Some(&buyer()))
        .unwrap();
    client
        .issue_storefront_invoice("shop", "quote", Some(&buyer()))
        .unwrap();
    let issued = client
        .issue_usage_invoice("shop", "enrollment", Some(&buyer()))
        .unwrap();

    assert_eq!(server.next().body, "");
    for _ in 0..3 {
        assert_eq!(
            sent_body(&server),
            json!({"buyerEmail": "accounts@example.com"})
        );
    }
    let invoice = issued.invoice.unwrap();
    assert_eq!(
        invoice.buyer_client_id.as_deref(),
        Some("platform-operator")
    );
    assert_eq!(invoice.buyer_user_uuid, None);
}

#[test]
fn scheduled_issuance_names_the_buyer_address_and_who_consented() {
    let server = FakeServer::start(vec![billing("usageSchedule")]);
    let client = CustdClient::new(&server.base_url, "t");
    let opt_in = UsageInvoiceOptIn {
        invoice_only_attested: true,
        buyer_email: Some("accounts@example.com".to_owned()),
    };
    let schedule = client
        .schedule_usage_invoice("shop", "enrollment", &opt_in)
        .unwrap();

    assert_eq!(
        sent_body(&server),
        json!({"invoiceOnlyAttested": true, "buyerEmail": "accounts@example.com"})
    );
    assert_eq!(schedule.consent_basis, UsageConsentBasis::PlatformOperator);
    assert_eq!(
        schedule.consented_by_client_id.as_deref(),
        Some("platform-operator")
    );
    assert_eq!(schedule.consented_by_user_uuid, None);
    assert_eq!(schedule.reason.as_deref(), Some("support_automation_off"));
}

#[test]
fn partner_terms_name_the_person_or_machine_that_recorded_them() {
    let server = FakeServer::start(vec![
        billing("partnerProductTerms"),
        billing("referralTerms"),
    ]);
    let client = CustdClient::new(&server.base_url, "t");
    let page = PartnerProductTermsPageRequest {
        storefront: "shop".to_owned(),
        offer_uuid: "offer".to_owned(),
        before: None,
    };
    let products = client.list_partner_product_terms(&page).unwrap().versions;
    let referrals = client
        .list_partner_referral_terms("partner", &PartnerReferralPageRequest { before: None })
        .unwrap()
        .versions;

    let operator = Some("platform-operator".to_owned());
    let recorders = |user: &str, client: &Option<String>| (user.to_owned(), client.clone());
    let want = vec![(String::new(), operator), (PERSON.to_owned(), None)];
    let product: Vec<_> = products
        .iter()
        .map(|v| recorders(&v.recorded_by_user_uuid, &v.recorded_by_client_id))
        .collect();
    let referral: Vec<_> = referrals
        .iter()
        .map(|v| recorders(&v.recorded_by_user_uuid, &v.recorded_by_client_id))
        .collect();
    assert_eq!(product, want);
    assert_eq!(referral, want);
}

#[test]
fn audit_events_keep_the_request_they_describe() {
    let page = include_str!("../../contract-fixtures/audit-request-details.json");
    let server = FakeServer::start(vec![answer(200, page)]);
    let events = CustdClient::new(&server.base_url, "t")
        .list_audit_events(&AuditEventQuery::default(), None)
        .unwrap()
        .events;

    assert_eq!(events[0].outcome, AuditEventOutcome::Viewed);
    assert_eq!(events[0].service.as_deref(), Some("billing"));
    assert_eq!(events[0].method.as_deref(), Some("GET"));
    assert_eq!(
        events[0].path.as_deref(),
        Some("/api/v1/billing/storefronts/{storefront}/invoices")
    );
    assert_eq!(
        events[0].permission.as_deref(),
        Some("billing.storefronts.manage")
    );
    assert_eq!(events[1].outcome.as_str(), "not_recorded");
    assert_eq!(events[1].operation_id.as_deref(), Some("operation-2"));
    assert_eq!(events[2].service, None);
}
