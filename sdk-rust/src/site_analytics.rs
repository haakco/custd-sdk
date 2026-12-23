//! A domain's traffic.

use serde::{Deserialize, Serialize};

use crate::api_path::{NO_BODY, SITE_DOMAINS, api_path, path_value};
use crate::client::CustdClient;
use crate::transport::Method;
use crate::wire::null_as_empty;
use crate::{Result, SiteTrafficCount, SiteTrafficCoverage, SiteTrafficCrawler};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteTraffic {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub countries: Vec<SiteTrafficCount>,
    pub coverage: SiteTrafficCoverage,
    /// Crawler requests, verified apart from claims to be.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub crawlers: Vec<SiteTrafficCrawler>,
    /// Every day of the range, oldest first.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub days: Vec<SiteTrafficDay>,
    pub domain_uuid: String,
    /// First UTC day, YYYY-MM-DD.
    pub from: String,
    pub generated_at: String,
    /// The most requested paths that answered 404.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub not_found_paths: Vec<SiteTrafficCount>,
    /// Referred requests by class; empty when none was recorded.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub referrer_classes: Vec<SiteTrafficReferrerClass>,
    /// The external referrer domains with the most requests.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub referrers: Vec<SiteTrafficReferrer>,
    /// The paths with the slowest p95, from each day's slowest.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub slow_paths: Vec<SiteTrafficSlowPath>,
    /// Requests by 2xx, 3xx, 4xx, 5xx and other.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub status_classes: Vec<SiteTrafficCount>,
    /// Last UTC day, YYYY-MM-DD.
    pub to: String,
    /// Absent when no hour of the range was read.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub totals: Option<SiteTrafficTotals>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteTrafficDay {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bytes: Option<i64>,
    pub coverage: SiteTrafficDayCoverage,
    /// UTC day, YYYY-MM-DD.
    pub date: String,
    pub hours_failed: i64,
    pub hours_missing: i64,
    pub hours_partial: i64,
    pub hours_read: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub not_found: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requests: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteTrafficReferrerClass {
    pub class: SiteTrafficClass,
    pub requests: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteTrafficReferrer {
    pub class: SiteTrafficClass,
    pub domain: String,
    pub requests: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteTrafficSlowPathDay {
    pub date: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_count: Option<i64>,
    pub max_ms: i64,
    pub p50_ms: i64,
    pub p95_ms: i64,
    pub p99_ms: i64,
    pub requests: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteTrafficSlowPath {
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub days: Vec<SiteTrafficSlowPathDay>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_count: Option<i64>,
    pub max_ms: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub method: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub p50_ms: Option<i64>,
    pub p95_ms: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub p99_ms: Option<i64>,
    pub path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub peak_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub peak_p95_ms: Option<i64>,
    pub requests: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteTrafficTotals {
    pub bytes: i64,
    /// Requests answered 404.
    pub not_found: i64,
    /// Median response time; absent without a request.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub p50_ms: Option<i64>,
    /// 95th percentile response time; absent without a request.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub p95_ms: Option<i64>,
    /// 99th percentile response time; absent without a request.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub p99_ms: Option<i64>,
    pub requests: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteTrafficDayCoverage {
    #[serde(rename = "complete")]
    Complete,
    #[serde(rename = "partial")]
    Partial,
    #[serde(rename = "missing")]
    Missing,
}

impl SiteTrafficDayCoverage {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Complete => "complete",
            Self::Partial => "partial",
            Self::Missing => "missing",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteTrafficClass {
    #[serde(rename = "search")]
    Search,
    #[serde(rename = "ai")]
    Ai,
    #[serde(rename = "social")]
    Social,
    #[serde(rename = "other")]
    Other,
}

impl SiteTrafficClass {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Search => "search",
            Self::Ai => "ai",
            Self::Social => "social",
            Self::Other => "other",
        }
    }
}

impl CustdClient {
    /// Get a domain's access-log traffic, errors, referrers and crawlers over a range of days.
    pub fn get_site_traffic(
        &self,
        domain_uuid: &str,
        from: Option<&str>,
        to: Option<&str>,
        company_slug: Option<&str>,
    ) -> Result<SiteTraffic> {
        let path = api_path(
            format!("{SITE_DOMAINS}/{}/traffic", path_value(domain_uuid)?),
            &[
                ("from", from.map(str::to_owned)),
                ("to", to.map(str::to_owned)),
            ],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }
}
