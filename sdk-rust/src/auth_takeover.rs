//! Auth takeover routes under `/api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/`:
//! bulk principal import (JSON or CSV), per-organisation MFA policy updates, and account-change
//! webhooks.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::api_path::NO_BODY;
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};
use crate::{AuthProjectEnvironmentOrganisation, Error, Result};

/// One principal row submitted for bulk import. `password_hash` is redacted in `Debug`.
#[derive(Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipalImportRow {
    pub email: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub first_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub organisation_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub organisation_slug: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub password_hash: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub roles: Option<Vec<String>>,
}

impl fmt::Debug for PrincipalImportRow {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("PrincipalImportRow")
            .field("email", &self.email)
            .field("first_name", &self.first_name)
            .field("last_name", &self.last_name)
            .field("organisation_id", &self.organisation_id)
            .field("organisation_slug", &self.organisation_slug)
            .field(
                "password_hash",
                &self.password_hash.as_ref().map(|_| "<redacted>"),
            )
            .field("role", &self.role)
            .field("roles", &self.roles)
            .finish()
    }
}

/// Request bulk-importing application principals (max 500 rows).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipalImportRequest {
    pub rows: Vec<PrincipalImportRow>,
}

/// Per-row outcome from [`CustdClient::import_application_principals`].
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipalImportRowResult {
    pub row: i64,
    pub email: String,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub principal_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

/// Summary response from [`CustdClient::import_application_principals`].
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipalImportResponse {
    pub project_id: String,
    pub environment_id: String,
    pub total: i64,
    pub created: i64,
    pub linked: i64,
    pub refused: i64,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub results: Vec<PrincipalImportRowResult>,
}

/// Request updating an organisation's MFA enforcement policy.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAuthProjectOrganisationRequest {
    pub mfa_required: Option<bool>,
}

/// Account-change webhook configuration for an auth project environment.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectAccountWebhook {
    pub id: String,
    pub company_id: String,
    pub environment_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subscription_id: Option<String>,
    pub endpoint_url: String,
    pub enabled: bool,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub event_types: Vec<String>,
    pub created_at: String,
}

/// Request creating or updating an auth project environment's account-change webhook.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertAuthProjectAccountWebhookRequest {
    pub endpoint_url: String,
    pub enabled: bool,
    pub event_types: Vec<String>,
}

fn parse_csv_line(line: &str) -> Result<Vec<String>> {
    let mut fields = Vec::new();
    let mut current = String::new();
    let mut chars = line.chars().peekable();
    let mut in_quotes = false;

    while let Some(ch) = chars.next() {
        match ch {
            '"' if in_quotes => {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    current.push('"');
                } else {
                    in_quotes = false;
                }
            }
            '"' if current.is_empty() => {
                in_quotes = true;
            }
            ',' if !in_quotes => {
                fields.push(current);
                current = String::new();
            }
            other => current.push(other),
        }
    }
    if in_quotes {
        return Err(Error::InvalidInput(
            "unterminated quoted field in principal import CSV".to_owned(),
        ));
    }
    fields.push(current);
    Ok(fields)
}

fn non_empty(value: Option<&String>) -> Option<String> {
    value
        .map(|v| v.trim())
        .filter(|v| !v.is_empty())
        .map(str::to_owned)
}

/// Parses a CSV document into [`PrincipalImportRow`] records. Supports camelCase or snake_case
/// header names and RFC-4180 quoted values; requires an `email` column.
pub fn parse_principal_import_csv(csv_text: &str) -> Result<Vec<PrincipalImportRow>> {
    let mut lines = csv_text
        .lines()
        .map(|l| l.trim_end_matches('\r'))
        .filter(|l| !l.trim().is_empty());
    let Some(header_line) = lines.next() else {
        return Err(Error::InvalidInput(
            "principal import CSV must include a header row".to_owned(),
        ));
    };
    let headers: Vec<String> = parse_csv_line(header_line)?
        .into_iter()
        .map(|h| h.trim().to_ascii_lowercase().replace('_', ""))
        .collect();
    if !headers.iter().any(|h| h == "email") {
        return Err(Error::InvalidInput(
            "principal import CSV header must include an `email` column".to_owned(),
        ));
    }

    let mut rows = Vec::new();
    for (idx, line) in lines.enumerate() {
        let values = parse_csv_line(line)?;
        let mut row = PrincipalImportRow::default();
        for (col, header) in headers.iter().enumerate() {
            let value = non_empty(values.get(col));
            match header.as_str() {
                "email" => row.email = value.unwrap_or_default(),
                "firstname" => row.first_name = value,
                "lastname" => row.last_name = value,
                "organisationid" | "organizationid" => row.organisation_id = value,
                "organisationslug" | "organizationslug" => row.organisation_slug = value,
                "passwordhash" => row.password_hash = value,
                "role" => row.role = value,
                "roles" => {
                    row.roles = value.map(|raw| {
                        raw.split(['|', ';'])
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(str::to_owned)
                            .collect()
                    });
                }
                _ => {}
            }
        }
        if row.email.is_empty() {
            return Err(Error::InvalidInput(format!(
                "principal import CSV row {} is missing `email`",
                idx + 2
            )));
        }
        rows.push(row);
    }
    Ok(rows)
}

impl CustdClient {
    /// Bulk-imports application principals (JSON payload, max 500 rows).
    pub fn import_application_principals(
        &self,
        project_id: &str,
        environment_id: &str,
        request: &PrincipalImportRequest,
    ) -> Result<PrincipalImportResponse> {
        let path = format!(
            "/api/v1/admin/auth-projects/{}/environments/{}/principals/import",
            percent_encode(project_id),
            percent_encode(environment_id)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Parses a CSV document with [`parse_principal_import_csv`] and bulk-imports the rows.
    pub fn import_application_principals_csv(
        &self,
        project_id: &str,
        environment_id: &str,
        csv_text: &str,
    ) -> Result<PrincipalImportResponse> {
        let rows = parse_principal_import_csv(csv_text)?;
        self.import_application_principals(
            project_id,
            environment_id,
            &PrincipalImportRequest { rows },
        )
    }

    /// Updates an organisation's MFA enforcement policy within an auth project environment.
    pub fn update_auth_project_organisation(
        &self,
        project_id: &str,
        environment_id: &str,
        organisation_id: &str,
        request: &UpdateAuthProjectOrganisationRequest,
    ) -> Result<AuthProjectEnvironmentOrganisation> {
        let path = format!(
            "/api/v1/admin/auth-projects/{}/environments/{}/organisations/{}",
            percent_encode(project_id),
            percent_encode(environment_id),
            percent_encode(organisation_id)
        );
        self.call(Method::Patch, &path, Some(request))
    }

    /// Reads the account-change webhook configuration for an auth project environment.
    pub fn get_auth_project_account_webhook(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<AuthProjectAccountWebhook> {
        let path = format!(
            "/api/v1/admin/auth-projects/{}/environments/{}/account-webhooks",
            percent_encode(project_id),
            percent_encode(environment_id)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Creates or updates the account-change webhook configuration for an auth project environment.
    pub fn upsert_auth_project_account_webhook(
        &self,
        project_id: &str,
        environment_id: &str,
        request: &UpsertAuthProjectAccountWebhookRequest,
    ) -> Result<AuthProjectAccountWebhook> {
        let path = format!(
            "/api/v1/admin/auth-projects/{}/environments/{}/account-webhooks",
            percent_encode(project_id),
            percent_encode(environment_id)
        );
        self.call(Method::Put, &path, Some(request))
    }
}
