//! Auth takeover routes under `/api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/`:
//! bulk principal import (JSON or CSV), per-organisation MFA policy updates, and account-change
//! webhooks.

use crate::client::CustdClient;
use crate::{Error, PrincipalImportRequest, PrincipalImportResponse, PrincipalImportRow, Result};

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
}
