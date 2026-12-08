//! The DMARC reports mailbox providers send about a domain.
//!
//! Request and response shapes follow the admin-api OpenAPI document. A system administrator
//! names the tenant with `company_slug`, sent as `?companySlug=`; a tenant credential passes `None`.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, SITE_DOMAINS, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

/// What a receiver did with messages.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DmarcDisposition {
    None,
    Quarantine,
    Reject,
}

/// One server a receiver saw sending as the domain; `address` is its IP address.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DmarcSource {
    pub address: String,
    pub messages: i64,
    pub disposition: DmarcDisposition,
    pub dkim_aligned: bool,
    pub spf_aligned: bool,
}

/// One aggregate report; `report_key` identifies it and `policy_domain` must be the domain.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDmarcReportRequest {
    pub report_key: String,
    pub policy_domain: String,
    pub reporter: String,
    pub period_start: String,
    pub period_end: String,
    pub sources: Vec<DmarcSource>,
}

/// The reports for one UTC day, as YYYY-MM-DD. A message passed when DKIM or SPF aligned.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DmarcDay {
    pub date: String,
    pub reports: i64,
    pub messages: i64,
    pub passed: i64,
    pub quarantined: i64,
    pub rejected: i64,
}

/// One sending address across the kept reports. A message passed when DKIM or SPF aligned.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DmarcSourceTotals {
    pub address: String,
    pub messages: i64,
    pub passed: i64,
    pub quarantined: i64,
    pub rejected: i64,
}

/// What receivers reported about mail sent as a domain. A day without a report is absent from
/// `days`: no data is not a pass.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDmarcReports {
    pub domain_uuid: String,
    /// Absent until the first report.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_received_at: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub days: Vec<DmarcDay>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub sources: Vec<DmarcSourceTotals>,
}

impl CustdClient {
    /// Get what receivers reported about mail sent as a domain.
    pub fn get_site_dmarc_reports(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteDmarcReports> {
        self.call(Method::Get, &dmarc_path(domain_uuid, company_slug), NO_BODY)
    }

    /// Keep one report. The same one again changes nothing; a different one under its key is
    /// refused (409).
    pub fn add_site_dmarc_report(
        &self,
        domain_uuid: &str,
        request: &SiteDmarcReportRequest,
        company_slug: Option<&str>,
    ) -> Result<SiteDmarcReports> {
        self.call(
            Method::Post,
            &dmarc_path(domain_uuid, company_slug),
            Some(request),
        )
    }
}

fn dmarc_path(domain_uuid: &str, company_slug: Option<&str>) -> String {
    api_path(
        format!(
            "{SITE_DOMAINS}/{}/dmarc-reports",
            percent_encode(domain_uuid)
        ),
        &[],
        company_slug,
    )
}
