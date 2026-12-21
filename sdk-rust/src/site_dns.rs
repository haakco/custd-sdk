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

/// Delegation, DNSSEC, CAA, and nameserver safety observations for one DNS check.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDnsHealth {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parent_nameservers: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub zone_nameservers: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub glue_matched: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub authoritative_all: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub soa_agreed: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub distinct_networks: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub open_recursion: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub open_axfr: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dangling_cnames: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dnssec_signed: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ds_matches_dnskey: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rrsig_earliest_expiry: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dnssec_algorithms: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub caa_issuers: Option<Vec<String>>,
}

/// Every lookup of one completed check.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDnsSnapshot {
    pub checked_at: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub lookups: Vec<SiteDnsLookup>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub health: Option<SiteDnsHealth>,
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

/// One record set the domain should publish; `host` is the domain or a name beneath it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DnsExpectation {
    pub host: String,
    pub record_type: SiteDnsRecordType,
    #[serde(rename = "match")]
    pub match_kind: SiteDnsMatch,
    /// exact: record contents. spf: senders, as include:x or ip4:x. dmarc: tags, as rua=mailto:x,
    /// or none.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub values: Vec<String>,
}

/// A declared record; `observed` and `since` describe its last definite result.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDnsExpectation {
    #[serde(flatten)]
    pub expectation: DnsExpectation,
    pub result: SiteDnsExpectationResult,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub observed: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub since: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checked_at: Option<String>,
}

/// Replaces a domain's declared records; an empty list removes them all.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct SiteDnsExpectationsRequest {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub expectations: Vec<DnsExpectation>,
}

/// A domain's declared records and their results.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SiteDnsExpectationList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub expectations: Vec<SiteDnsExpectation>,
}

/// A domain's record history, newest first.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SiteDnsHistory {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub periods: Vec<SiteDnsPeriod>,
}

/// A stretch of time during which one record's answer stayed the same.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDnsPeriod {
    pub host: String,
    pub record_kind: SiteDnsRecordKind,
    /// Empty while there was no record.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub contents: Vec<String>,
    pub state: SiteDnsAnswerState,
    /// True for the answer when watching began, which may be older than `started_at`.
    pub from_start: bool,
    pub started_at: String,
    /// The last check that saw this answer.
    pub confirmed_at: String,
    /// Absent while it is the current answer.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ended_at: Option<String>,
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
    #[serde(rename = "safety")]
    Safety,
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
            Self::Safety => "safety",
        }
    }
}

/// A DNS record type; `SOA` cannot be declared as expected.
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
    #[serde(rename = "CAA")]
    Caa,
    #[serde(rename = "DS")]
    Ds,
    #[serde(rename = "DNSKEY")]
    Dnskey,
    #[serde(rename = "RRSIG")]
    Rrsig,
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
            Self::Caa => "CAA",
            Self::Ds => "DS",
            Self::Dnskey => "DNSKEY",
            Self::Rrsig => "RRSIG",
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

/// How a declared record is compared with what is published.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteDnsMatch {
    /// Exactly the declared values and no others of that type.
    #[serde(rename = "exact")]
    Exact,
    /// One SPF policy that lets every declared sender through.
    #[serde(rename = "spf")]
    Spf,
    /// One valid DMARC policy that carries every declared tag.
    #[serde(rename = "dmarc")]
    Dmarc,
}

impl SiteDnsMatch {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Exact => "exact",
            Self::Spf => "spf",
            Self::Dmarc => "dmarc",
        }
    }
}

/// What the checks say about a declared record.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteDnsExpectationResult {
    #[serde(rename = "pending")]
    Pending,
    #[serde(rename = "matched")]
    Matched,
    #[serde(rename = "different")]
    Different,
    #[serde(rename = "missing")]
    Missing,
    /// No server gave an answer; never read it as missing.
    #[serde(rename = "unknown")]
    Unknown,
}

impl SiteDnsExpectationResult {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Matched => "matched",
            Self::Different => "different",
            Self::Missing => "missing",
            Self::Unknown => "unknown",
        }
    }
}

/// The kind of record a history period follows; SPF and DMARC are their TXT policies.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteDnsRecordKind {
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
    #[serde(rename = "TXT")]
    Txt,
    #[serde(rename = "SPF")]
    Spf,
    #[serde(rename = "DMARC")]
    Dmarc,
    #[serde(rename = "CAA")]
    Caa,
    #[serde(rename = "DS")]
    Ds,
    #[serde(rename = "DNSKEY")]
    Dnskey,
}

impl SiteDnsRecordKind {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::A => "A",
            Self::Aaaa => "AAAA",
            Self::Cname => "CNAME",
            Self::Mx => "MX",
            Self::Ns => "NS",
            Self::Txt => "TXT",
            Self::Spf => "SPF",
            Self::Dmarc => "DMARC",
            Self::Caa => "CAA",
            Self::Ds => "DS",
            Self::Dnskey => "DNSKEY",
        }
    }
}

/// How a record's servers answered during a period.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteDnsAnswerState {
    /// Every server gave the same answer.
    #[serde(rename = "steady")]
    Steady,
    /// Servers disagreed; `contents` is everything they gave.
    #[serde(rename = "mixed")]
    Mixed,
    /// An address kept changing inside one pool; `contents` is the pool.
    #[serde(rename = "rotating")]
    Rotating,
}

impl SiteDnsAnswerState {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Steady => "steady",
            Self::Mixed => "mixed",
            Self::Rotating => "rotating",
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

    /// Get the records a domain should publish and whether each does.
    pub fn list_site_dns_expectations(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteDnsExpectationList> {
        let path = dns_expectations_path(domain_uuid, company_slug);
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Replace the records a domain should publish; an empty list removes them all.
    pub fn set_site_dns_expectations(
        &self,
        domain_uuid: &str,
        request: &SiteDnsExpectationsRequest,
        company_slug: Option<&str>,
    ) -> Result<SiteDnsExpectationList> {
        let path = dns_expectations_path(domain_uuid, company_slug);
        self.call(Method::Put, &path, Some(request))
    }

    /// Get how a domain's records have changed, newest first.
    pub fn list_site_dns_history(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteDnsHistory> {
        let path = api_path(
            format!("{SITE_DOMAINS}/{}/dns-history", percent_encode(domain_uuid)),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }
}

fn dns_expectations_path(domain_uuid: &str, company_slug: Option<&str>) -> String {
    api_path(
        format!(
            "{SITE_DOMAINS}/{}/dns-expectations",
            percent_encode(domain_uuid)
        ),
        &[],
        company_slug,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dns_expectations_tolerate_null_lists_and_clear_with_an_empty_one() {
        let list: SiteDnsExpectationList = serde_json::from_str(
            r#"{"expectations":[{"host":"example.com","recordType":"MX","match":"exact",
                "values":null,"result":"pending","observed":null}]}"#,
        )
        .unwrap();
        assert_eq!(
            list.expectations[0].result,
            SiteDnsExpectationResult::Pending
        );
        assert!(list.expectations[0].observed.is_empty());

        let clear = serde_json::to_string(&SiteDnsExpectationsRequest::default()).unwrap();
        assert_eq!(clear, r#"{"expectations":[]}"#);
    }
}
