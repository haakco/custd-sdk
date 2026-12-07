//! A domain's DNS check: what its own nameservers publish for the website and mail.
//!
//! Request and response shapes follow the admin-api OpenAPI document. A system administrator
//! names the tenant with `company_slug`, sent as `?companySlug=`; a tenant credential passes `None`.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, SITE_DOMAINS, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

/// A domain's DNS check; `snapshot` is the last completed reading, absent before the first.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDnsCheck {
    pub domain_uuid: String,
    pub state: SiteDnsCheckState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_failure: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub snapshot: Option<SiteDnsSnapshot>,
}

/// Every lookup of one completed check.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDnsSnapshot {
    pub checked_at: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub lookups: Vec<SiteDnsLookup>,
}

/// One name and record type; `agreed` is false when the servers gave different records.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDnsLookup {
    pub purpose: SiteDnsPurpose,
    pub host: String,
    pub record_type: SiteDnsRecordType,
    pub outcome: SiteDnsOutcome,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub records: Vec<SiteDnsRecord>,
    pub agreed: bool,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub answers: Vec<SiteDnsAnswer>,
}

/// What one DNS server, named by `source`, returned.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDnsAnswer {
    pub source: String,
    pub authoritative: bool,
    pub status: SiteDnsAnswerStatus,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub records: Vec<SiteDnsRecord>,
}

/// One DNS record.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDnsRecord {
    pub record_type: SiteDnsRecordType,
    pub content: String,
    pub ttl_seconds: u32,
}

/// Where a domain's DNS check stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteDnsCheckState {
    #[serde(rename = "queued")]
    Queued,
    #[serde(rename = "running")]
    Running,
    #[serde(rename = "completed")]
    Completed,
    #[serde(rename = "failed")]
    Failed,
}

impl SiteDnsCheckState {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Queued => "queued",
            Self::Running => "running",
            Self::Completed => "completed",
            Self::Failed => "failed",
        }
    }
}

/// What a DNS lookup is for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteDnsPurpose {
    #[serde(rename = "delegation")]
    Delegation,
    #[serde(rename = "website")]
    Website,
    #[serde(rename = "mail")]
    Mail,
    #[serde(rename = "spf")]
    Spf,
    #[serde(rename = "dmarc")]
    Dmarc,
    #[serde(rename = "dkim")]
    Dkim,
}

impl SiteDnsPurpose {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Delegation => "delegation",
            Self::Website => "website",
            Self::Mail => "mail",
            Self::Spf => "spf",
            Self::Dmarc => "dmarc",
            Self::Dkim => "dkim",
        }
    }
}

/// A DNS record type; `CNAME` is only ever returned, never looked up.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteDnsRecordType {
    #[serde(rename = "A")]
    A,
    #[serde(rename = "AAAA")]
    Aaaa,
    #[serde(rename = "CNAME")]
    Cname,
    #[serde(rename = "MX")]
    Mx,
    #[serde(rename = "NS")]
    Ns,
    #[serde(rename = "SOA")]
    Soa,
    #[serde(rename = "TXT")]
    Txt,
}

impl SiteDnsRecordType {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::A => "A",
            Self::Aaaa => "AAAA",
            Self::Cname => "CNAME",
            Self::Mx => "MX",
            Self::Ns => "NS",
            Self::Soa => "SOA",
            Self::Txt => "TXT",
        }
    }
}

/// What a lookup established.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteDnsOutcome {
    #[serde(rename = "found")]
    Found,
    #[serde(rename = "missing")]
    Missing,
    /// No server gave an answer; never read it as missing.
    #[serde(rename = "unknown")]
    Unknown,
}

impl SiteDnsOutcome {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Found => "found",
            Self::Missing => "missing",
            Self::Unknown => "unknown",
        }
    }
}

/// How one server answered.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteDnsAnswerStatus {
    #[serde(rename = "answer")]
    Answer,
    #[serde(rename = "no_such_name")]
    NoSuchName,
    #[serde(rename = "no_records")]
    NoRecords,
    #[serde(rename = "server_failure")]
    ServerFailure,
    #[serde(rename = "timeout")]
    Timeout,
}

impl SiteDnsAnswerStatus {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Answer => "answer",
            Self::NoSuchName => "no_such_name",
            Self::NoRecords => "no_records",
            Self::ServerFailure => "server_failure",
            Self::Timeout => "timeout",
        }
    }
}

impl CustdClient {
    /// Get a domain's DNS check state and its last completed reading.
    pub fn get_site_dns_check(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteDnsCheck> {
        let path = api_path(
            format!("{SITE_DOMAINS}/{}/dns-check", percent_encode(domain_uuid)),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Queue a DNS check; read the result with `get_site_dns_check`.
    pub fn request_site_dns_check(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteDnsCheck> {
        let path = api_path(
            format!("{SITE_DOMAINS}/{}/dns-check", percent_encode(domain_uuid)),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, NO_BODY)
    }
}
