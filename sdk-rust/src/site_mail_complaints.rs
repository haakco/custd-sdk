//! Mail complaint summary reports kept for a domain over the last 90 days.
//!
//! Request and response shapes follow the admin-api OpenAPI document. A system administrator
//! names the tenant with `company_slug`, sent as `?companySlug=`; a tenant credential passes `None`.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, SITE_DOMAINS, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

/// Mailbox provider or feedback loop source that sent a complaint report.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MailComplaintProvider {
    Yahoo,
    MicrosoftJmrp,
    Other,
}

/// One summary mail complaint report for a domain.
/// Raw messages, subjects, bodies, and recipient addresses are never accepted or kept.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteMailComplaintRequest {
    pub report_key: String,
    pub provider: MailComplaintProvider,
    pub incidents: i64,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub reported_domains: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reported_at: Option<String>,
}

/// Mail complaint totals for one UTC day, as YYYY-MM-DD.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SiteMailComplaintDay {
    pub date: String,
    pub reports: i64,
    pub incidents: i64,
}

/// One kept mail complaint summary record.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteMailComplaintRecord {
    pub report_key: String,
    pub provider: MailComplaintProvider,
    pub incidents: i64,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub reported_domains: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reported_at: Option<String>,
    pub received_at: String,
}

/// Kept mail complaint summary for a domain over the last 90 days.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteMailComplaints {
    pub domain_uuid: String,
    /// Absent until the first complaint report.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_received_at: Option<String>,
    pub total_incidents: i64,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub days: Vec<SiteMailComplaintDay>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub recent: Vec<SiteMailComplaintRecord>,
}

impl CustdClient {
    /// Get mail complaint summaries kept for a domain over the last 90 days.
    pub fn get_site_mail_complaints(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteMailComplaints> {
        self.call(
            Method::Get,
            &mail_complaints_path(domain_uuid, company_slug),
            NO_BODY,
        )
    }

    /// Keep one mail complaint summary report. The same one again changes nothing; a different
    /// one under its key is refused (409).
    pub fn add_site_mail_complaint(
        &self,
        domain_uuid: &str,
        request: &SiteMailComplaintRequest,
        company_slug: Option<&str>,
    ) -> Result<SiteMailComplaints> {
        self.call(
            Method::Post,
            &mail_complaints_path(domain_uuid, company_slug),
            Some(request),
        )
    }
}

fn mail_complaints_path(domain_uuid: &str, company_slug: Option<&str>) -> String {
    api_path(
        format!(
            "{SITE_DOMAINS}/{}/mail-complaints",
            percent_encode(domain_uuid)
        ),
        &[],
        company_slug,
    )
}
