//! Every integration test, linked as one program: each program of its own is a 50 to 200 MB copy of the SDK in
//! `target`. A new test file is a module here, and `every_test_file_is_in_the_suite` fails when one is left out.

mod admin_requests;
mod app;
mod app_files;
mod app_hosting_domains;
mod app_hosting_org_databases;
mod app_hosting_round_trips;
mod app_notifications;
mod app_plans;
mod app_processing;
mod app_profile_contacts;
mod app_realtime;
mod app_sdk_s4_s6;
mod application_token_verifier;
mod auth_domain_setup;
mod auth_project_deletion;
mod auth_takeover;
mod campaign_contacts;
mod campaign_journeys;
mod campaign_release6_7;
mod company_domain_takeover;
mod company_domains;
mod contract_behaviour;
mod custd_notification_signature;
mod custd_signature;
mod domain_releases;
mod error_tracking;
mod fake_clock;
mod fake_custd_steps_2_to_6;
mod http_endpoint_timing;
mod ingest;
mod machine_access;
mod measurement;
mod native_sign_in_https;
mod org_db_router;
mod platform_billing;
mod project_secrets;
mod protected_domains;
mod realtime_subscriber;
mod resource_usage;
mod site_ai_settings;
mod site_domain_ownership;
mod site_remedy;
mod site_status_page;
mod site_warming;
mod support;
mod support_desk;
mod surface_conformance;
mod tracing_capture;
mod visitor_address;
mod workflow_handler;

#[test]
fn every_test_file_is_in_the_suite() {
    let suite = include_str!("suite.rs");
    let left_out: Vec<String> = std::fs::read_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/tests"))
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .filter_map(|file| file.strip_suffix(".rs").map(str::to_owned))
        .filter(|name| name != "suite" && !suite.lines().any(|line| line == format!("mod {name};")))
        .collect();

    assert!(
        left_out.is_empty(),
        "add these files of tests/ to tests/suite.rs: {left_out:?}"
    );
}
