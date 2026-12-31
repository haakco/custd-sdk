//! Rows for the surface conformance test, one file per SDK module.

mod account_help;
mod accounting;
mod admin_actions;
mod admin_apps;
mod admin_sites;
mod admin_users;
mod alerts;
mod analytics_events;
mod analytics_reads;
mod app_files;
mod app_hosting;
mod app_notifications;
mod app_processing;
mod app_profile;
mod audit_accounting;
mod auth_project_client_releases;
mod auth_project_directories;
mod auth_project_domains;
mod auth_project_releases;
mod auth_project_roles;
mod auth_projects;
mod auth_takeover;
mod campaign_email;
mod company_domains;
mod company_roles;
mod dashboards;
mod data_labels;
mod data_scopes;
mod data_spaces;
mod domain_releases;
mod error_issues;
mod event_types;
mod hand_written;
mod ingest;
mod machine_access;
mod mcp_approvals;
mod measurement_predictions;
mod measurement_projects;
mod measurement_reads;
mod mobile_error_capture;
mod notifications;
mod oauth_clients;
mod offboarding;
mod privacy;
mod producers;
mod project_secrets;
mod protected_domains;
mod reporting;
mod reporting_packs;
mod retention;
mod schema_registry;
mod site_ai_owner;
mod site_analytics;
mod site_domain_moves;
mod site_domains;
mod site_findings;
mod site_insights_admin;
mod site_keywords;
mod site_monitors;
mod site_pages;
mod site_reports;
mod site_search;
mod site_web_data;
mod steps_2_to_6;
mod storage_usage;
mod storefront;
mod subject_exports;
mod system_operations;
mod telemetry;
mod tenant_manifest;
mod tenant_storage;
mod tenants;
mod time_plans;
mod uncertainty_models;
mod workflow_timings;
mod workflows;

use custd_sdk::{AuditEventQuery, AuditEventsScope};
use serde::Serialize;
use serde::de::{DeserializeOwned, Error};
use serde_json::Value;

use crate::surface_conformance::Row;

/// A request body from JSON holding the required fields only.
pub fn body<T: DeserializeOwned>(json: &str) -> T {
    serde_json::from_str(json).unwrap()
}

/// An audit filter with every field set.
pub fn audit_query() -> AuditEventQuery {
    let text = |value: &str| Some(value.to_owned());
    AuditEventQuery {
        scope: Some(AuditEventsScope::Tenant),
        affected_tenant_slug: text("acme"),
        since: text("s-1"),
        until: text("u-1"),
        actor_kind: text("k-1"),
        actor_reference: text("r-1"),
        action: text("a-1"),
        resource_type: text("t-1"),
        resource_id: text("i-1"),
        outcome: text("o-1"),
        correlation_id: text("c-1"),
        environment_id: text("e-1"),
        changes_only: Some(true),
        limit: Some(7),
        cursor: text("n-1"),
    }
}

/// Decodes an example and encodes it again: every field the example sets must survive, so a
/// misspelt optional field fails here instead of silently decoding as `None`.
pub fn round_trip<T: DeserializeOwned + Serialize>(value: &Value) -> Result<(), serde_json::Error> {
    encodes_as::<T>(value, value)
}

/// [`round_trip`] for an answer whose object at `pointer` may leave out the fields in `defaults`:
/// they must come back with those values.
pub fn round_trip_filling<T: DeserializeOwned + Serialize>(
    value: &Value,
    pointer: &str,
    defaults: Value,
) -> Result<(), serde_json::Error> {
    let mut filled = value.clone();
    let object = filled.pointer_mut(pointer).unwrap();
    let sent = std::mem::replace(object, defaults);
    let Value::Object(sent) = sent else {
        panic!("{pointer} is not an object");
    };
    object.as_object_mut().unwrap().extend(sent);
    encodes_as::<T>(value, &filled)
}

/// Accepts only `{}`, the whole answer of an action that returns nothing.
pub fn empty_object(value: &Value) -> Result<(), serde_json::Error> {
    if value.as_object().is_some_and(serde_json::Map::is_empty) {
        Ok(())
    } else {
        Err(serde_json::Error::custom(format!("{value} is not empty")))
    }
}

fn encodes_as<T: DeserializeOwned + Serialize>(
    value: &Value,
    expected: &Value,
) -> Result<(), serde_json::Error> {
    let encoded = serde_json::to_value(T::deserialize(value)?)?;
    if set_fields(expected) == set_fields(&encoded) {
        Ok(())
    } else {
        Err(serde_json::Error::custom(format!(
            "round trip changed {value} into {encoded}"
        )))
    }
}

/// The value without null fields, empty lists or `$schema`, which mean the same
/// as absent.
fn set_fields(value: &Value) -> Value {
    match value {
        Value::Object(fields) => Value::Object(
            fields
                .iter()
                .filter(|(name, _)| *name != "$schema")
                .map(|(name, value)| (name.clone(), set_fields(value)))
                .filter(|(_, value)| !is_unset(value))
                .collect(),
        ),
        Value::Array(items) => Value::Array(items.iter().map(set_fields).collect()),
        other => other.clone(),
    }
}

fn is_unset(value: &Value) -> bool {
    value.is_null() || value.as_array().is_some_and(Vec::is_empty)
}

/// Every site-domain row.
pub fn site_rows() -> Vec<Row> {
    let mut rows = Vec::new();
    rows.extend(site_domains::rows());
    rows.extend(site_domain_moves::rows());
    rows.extend(site_findings::rows());
    rows.extend(site_monitors::rows());
    rows.extend(site_pages::rows());
    rows.extend(site_search::rows());
    rows.extend(site_keywords::rows());
    rows.extend(site_web_data::rows());
    rows.extend(site_reports::rows());
    rows.extend(site_analytics::rows());
    rows
}

/// Every admin, app-profile and public row outside the site domains.
pub fn admin_rows() -> Vec<Row> {
    let mut rows = Vec::new();
    rows.extend(admin_apps::rows());
    rows.extend(auth_projects::rows());
    rows.extend(auth_project_roles::rows());
    rows.extend(auth_project_client_releases::rows());
    rows.extend(auth_project_domains::rows());
    rows.extend(app_profile::rows());
    rows.extend(app_hosting::rows());
    rows.extend(app_files::rows());
    rows.extend(app_notifications::rows());
    rows.extend(app_processing::rows());
    rows.extend(steps_2_to_6::rows());
    rows.extend(accounting::rows());
    rows.extend(alerts::rows());
    rows.extend(dashboards::rows());
    rows.extend(project_secrets::rows());
    rows.extend(auth_takeover::rows());
    rows.extend(storefront::rows());
    rows.extend(auth_project_directories::rows());
    rows.extend(auth_project_releases::rows());
    rows.extend(producers::rows());
    rows.extend(data_spaces::rows());
    rows.extend(tenant_storage::rows());
    rows.extend(admin_sites::rows());
    rows.extend(hand_written::rows());
    rows.extend(site_ai_owner::rows());
    rows
}

/// Every measurement, time-plan, workflow-timing, uncertainty-model, reporting and event-query row.
pub fn measurement_and_reporting_rows() -> Vec<Row> {
    let mut rows = Vec::new();
    rows.extend(measurement_predictions::rows());
    rows.extend(measurement_projects::rows());
    rows.extend(time_plans::rows());
    rows.extend(workflow_timings::rows());
    rows.extend(uncertainty_models::rows());
    rows.extend(reporting::rows());
    rows.extend(reporting_packs::rows());
    rows.extend(analytics_events::rows());
    rows.extend(measurement_reads::rows());
    rows.extend(analytics_reads::rows());
    rows.extend(telemetry::rows());
    rows
}

/// Every tenant, user, operations, privacy, offboarding, data-governance, notification, workflow and
/// review row.
pub fn platform_admin_rows() -> Vec<Row> {
    let mut rows = Vec::new();
    rows.extend(tenants::rows());
    rows.extend(workflows::rows());
    rows.extend(account_help::rows());
    rows.extend(admin_users::rows());
    rows.extend(company_roles::rows());
    rows.extend(oauth_clients::rows());
    rows.extend(protected_domains::rows());
    rows.extend(company_domains::rows());
    rows.extend(domain_releases::rows());
    rows.extend(machine_access::rows());
    rows.extend(system_operations::rows());
    rows.extend(storage_usage::rows());
    rows.extend(audit_accounting::rows());
    rows.extend(privacy::rows());
    rows.extend(retention::rows());
    rows.extend(offboarding::rows());
    rows.extend(subject_exports::rows());
    rows.extend(data_labels::rows());
    rows.extend(data_scopes::rows());
    rows.extend(event_types::rows());
    rows.extend(campaign_email::rows());
    rows.extend(notifications::rows());
    rows.extend(error_issues::rows());
    rows.extend(mcp_approvals::rows());
    rows.extend(site_insights_admin::rows());
    rows.extend(tenant_manifest::rows());
    rows.extend(admin_actions::rows());
    rows
}

/// Every ingest-api and schema-registry row.
pub fn ingest_rows() -> Vec<Row> {
    let mut rows = schema_registry::rows();
    rows.extend(ingest::rows());
    rows.extend(mobile_error_capture::rows());
    rows
}
