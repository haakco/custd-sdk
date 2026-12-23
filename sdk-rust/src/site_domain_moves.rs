//! A domain's tracked moves (move-in, move-out, nameserver change) and its registration history.
//!
//! Request and response shapes follow the admin-api OpenAPI document. A system administrator
//! names the tenant with `company_slug`, sent as `?companySlug=`; a tenant credential passes `None`.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, SITE_DOMAINS, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::site_dns::{DnsExpectation, SiteDnsSnapshot};
use crate::transport::{Method, percent_encode};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SiteDomainMoveDirection {
    MoveIn,
    MoveOut,
    NameserverChange,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SiteDomainMoveState {
    Active,
    Completed,
    Expired,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SiteDomainMoveWarningCode {
    HighTtl,
    DroppedRecord,
    MailDropped,
    StaleDs,
    Regressed,
}

/// One tracked move, with its steps, warnings and the records before and after.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDomainMove {
    pub uuid: String,
    pub domain_uuid: String,
    pub direction: SiteDomainMoveDirection,
    pub state: SiteDomainMoveState,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub expected_records: Vec<DnsExpectation>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub steps: Vec<SiteDomainMoveStep>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub warnings: Vec<SiteDomainMoveWarning>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub before_snapshot: Option<SiteDnsSnapshot>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub after_snapshot: Option<SiteDnsSnapshot>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub diff: Vec<SiteDomainMoveDiffRecord>,
    /// Checks in a row that matched; the move completes at `required_matches`.
    pub consecutive_matches: i64,
    pub required_matches: i64,
    pub started_at: String,
    pub expires_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_checked_at: Option<String>,
}

/// One step of a move.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDomainMoveStep {
    pub key: String,
    pub label: String,
    pub done: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ttl_remaining_seconds: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

/// Something about a move that needs attention.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDomainMoveWarning {
    pub code: SiteDomainMoveWarningCode,
    pub message: String,
    pub detected_at: String,
}

/// One record set that differs between the snapshots before and after a move.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDomainMoveDiffRecord {
    pub host: String,
    pub record_type: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub before: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub after: Vec<String>,
}

/// A domain's tracked moves, newest first.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SiteDomainMoveList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub moves: Vec<SiteDomainMove>,
}

/// Starts tracking a move.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartSiteDomainMoveRequest {
    pub direction: SiteDomainMoveDirection,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub expected_records: Vec<DnsExpectation>,
    /// 72 when unset, at most 336.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration_hours: Option<i64>,
    /// 3 when unset, at most 10.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub required_matches: Option<i64>,
}

/// Extends an active move's expiry by 1 to 168 hours.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtendSiteDomainMoveRequest {
    pub add_hours: i64,
}

/// A domain's registration readings, newest first; a period starts only when a reading changes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SiteRegistrationHistory {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub periods: Vec<SiteRegistrationPeriod>,
}

/// One span during which a domain's registration read the same.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteRegistrationPeriod {
    pub domain: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub registrar: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub nameservers: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub statuses: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    pub from_start: bool,
    pub started_at: String,
    pub confirmed_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ended_at: Option<String>,
}

impl CustdClient {
    /// List a domain's tracked moves, newest first.
    pub fn list_site_domain_moves(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteDomainMoveList> {
        let path = moves_path(domain_uuid, "", company_slug);
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Start tracking a domain move.
    pub fn start_site_domain_move(
        &self,
        domain_uuid: &str,
        request: &StartSiteDomainMoveRequest,
        company_slug: Option<&str>,
    ) -> Result<SiteDomainMove> {
        let path = moves_path(domain_uuid, "", company_slug);
        self.call(Method::Post, &path, Some(request))
    }

    /// Read one domain move.
    pub fn get_site_domain_move(
        &self,
        domain_uuid: &str,
        move_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteDomainMove> {
        let item = format!("/{}", percent_encode(move_uuid));
        let path = moves_path(domain_uuid, &item, company_slug);
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Extend an active domain move's expiry.
    pub fn extend_site_domain_move(
        &self,
        domain_uuid: &str,
        move_uuid: &str,
        request: &ExtendSiteDomainMoveRequest,
        company_slug: Option<&str>,
    ) -> Result<SiteDomainMove> {
        let item = format!("/{}/extend", percent_encode(move_uuid));
        let path = moves_path(domain_uuid, &item, company_slug);
        self.call(Method::Post, &path, Some(request))
    }

    /// Cancel an active domain move.
    pub fn cancel_site_domain_move(
        &self,
        domain_uuid: &str,
        move_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteDomainMove> {
        let item = format!("/{}/cancel", percent_encode(move_uuid));
        let path = moves_path(domain_uuid, &item, company_slug);
        self.call(Method::Post, &path, NO_BODY)
    }

    /// List a domain's registration readings, newest first.
    pub fn get_site_registration_history(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteRegistrationHistory> {
        let path = api_path(
            format!(
                "{SITE_DOMAINS}/{}/registration-history",
                percent_encode(domain_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }
}

fn moves_path(domain_uuid: &str, item: &str, company_slug: Option<&str>) -> String {
    api_path(
        format!("{SITE_DOMAINS}/{}/moves{item}", percent_encode(domain_uuid)),
        &[],
        company_slug,
    )
}
