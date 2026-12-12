//! Google Postmaster Tools spam-rate readings and freshness summary for a domain.
//!
//! Request and response shapes follow the admin-api OpenAPI document. A system administrator
//! names the tenant with `company_slug`, sent as `?companySlug=`; a tenant credential passes `None`.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, SITE_DOMAINS, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

/// Describes a daily Google Postmaster reading or overall summary status.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SitePostmasterStatus {
    Ok,
    NoData,
    Stale,
    NotEnrolled,
}

/// One daily Google Postmaster Tools spam-rate reading.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SitePostmasterReadingRequest {
    pub metric_date: String,
    pub status: SitePostmasterStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub spam_rate: Option<f64>,
    pub polled_at: String,
}

/// One UTC day's Google Postmaster Tools reading.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SitePostmasterDay {
    pub date: String,
    pub status: SitePostmasterStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub spam_rate: Option<f64>,
    pub polled_at: String,
}

/// Kept Google Postmaster Tools summary for a domain.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SitePostmasterSummary {
    pub domain_uuid: String,
    pub status: SitePostmasterStatus,
    pub stale: bool,
    /// Absent until the first Postmaster poll.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_polled_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub latest_metric_date: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub latest_spam_rate: Option<f64>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub days: Vec<SitePostmasterDay>,
}

impl CustdClient {
    /// Get Google Postmaster Tools spam-rate summary and freshness for a domain.
    pub fn get_site_mail_postmaster(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SitePostmasterSummary> {
        self.call(
            Method::Get,
            &mail_postmaster_path(domain_uuid, company_slug),
            NO_BODY,
        )
    }

    /// Record one daily Google Postmaster Tools spam-rate reading for a domain.
    pub fn add_site_mail_postmaster_reading(
        &self,
        domain_uuid: &str,
        request: &SitePostmasterReadingRequest,
        company_slug: Option<&str>,
    ) -> Result<SitePostmasterSummary> {
        self.call(
            Method::Post,
            &mail_postmaster_path(domain_uuid, company_slug),
            Some(request),
        )
    }
}

fn mail_postmaster_path(domain_uuid: &str, company_slug: Option<&str>) -> String {
    api_path(
        format!(
            "{SITE_DOMAINS}/{}/mail-postmaster",
            percent_encode(domain_uuid)
        ),
        &[],
        company_slug,
    )
}
