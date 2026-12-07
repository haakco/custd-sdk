//! A domain's mail check: its mail servers and the addresses it sends from.
//!
//! Request and response shapes follow the admin-api OpenAPI document. A system administrator
//! names the tenant with `company_slug`, sent as `?companySlug=`; a tenant credential passes `None`.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, SITE_DOMAINS, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::site_dns::SiteDnsCheckState;
use crate::transport::{Method, percent_encode};

/// A domain's sending addresses and mail check; `snapshot` is absent until the first completes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteMailCheck {
    pub domain_uuid: String,
    pub state: SiteDnsCheckState,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub senders: Vec<SiteMailSender>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub snapshot: Option<SiteMailSnapshot>,
}

/// A public IP address that sends the domain's mail, and the name its reverse DNS should give.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteMailSender {
    pub address: String,
    pub name: String,
}

/// Replaces the addresses a domain sends mail from; an empty list removes them all.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct SiteMailSendersRequest {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub senders: Vec<SiteMailSender>,
}

/// Every mail server and sending address checked together.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteMailSnapshot {
    pub checked_at: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub subjects: Vec<SiteMailSubject>,
}

/// A mail server the domain's MX records name, or an address it sends from.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteMailSubject {
    pub host: String,
    /// Set for a sending address; absent for a mail server.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub address: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub checks: Vec<MailCheck>,
}

/// One check's result; `last_result` and `since` are its last definite result and when that began.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MailCheck {
    pub kind: SiteMailCheckKind,
    pub result: SiteMailCheckResult,
    /// What was found, for a person to read.
    pub detail: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_result: Option<SiteMailCheckResult>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub since: Option<String>,
}

/// One thing checked about a mail server or sending address.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteMailCheckKind {
    /// A mail server's name has an address of its own, not an alias.
    #[serde(rename = "address")]
    Address,
    /// A mail server offers encryption with a certificate for its name.
    #[serde(rename = "encryption")]
    Encryption,
    /// A sending address's reverse DNS gives its name.
    #[serde(rename = "reverse-dns")]
    ReverseDns,
    /// The name gives the sending address back.
    #[serde(rename = "forward-dns")]
    ForwardDns,
    /// The sending address is not on NordSpam.
    #[serde(rename = "blocklist-nordspam")]
    BlocklistNordspam,
    /// The sending address is not on PSBL.
    #[serde(rename = "blocklist-psbl")]
    BlocklistPsbl,
}

impl SiteMailCheckKind {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Address => "address",
            Self::Encryption => "encryption",
            Self::ReverseDns => "reverse-dns",
            Self::ForwardDns => "forward-dns",
            Self::BlocklistNordspam => "blocklist-nordspam",
            Self::BlocklistPsbl => "blocklist-psbl",
        }
    }
}

/// What a mail check concluded.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SiteMailCheckResult {
    #[serde(rename = "passed")]
    Passed,
    #[serde(rename = "failed")]
    Failed,
    /// Nothing definite was learned; never read it as failed.
    #[serde(rename = "unknown")]
    Unknown,
}

impl SiteMailCheckResult {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Passed => "passed",
            Self::Failed => "failed",
            Self::Unknown => "unknown",
        }
    }
}

impl CustdClient {
    /// Get a domain's sending addresses and the latest check of them and its mail servers.
    pub fn get_site_mail_check(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteMailCheck> {
        let path = api_path(
            format!("{SITE_DOMAINS}/{}/mail-check", percent_encode(domain_uuid)),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Queue a mail check; read the result with `get_site_mail_check`. No mail is sent.
    pub fn request_site_mail_check(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<SiteMailCheck> {
        let path = api_path(
            format!("{SITE_DOMAINS}/{}/mail-check", percent_encode(domain_uuid)),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Replace the addresses a domain sends mail from and queue a check; an empty list removes all.
    pub fn set_site_mail_senders(
        &self,
        domain_uuid: &str,
        request: &SiteMailSendersRequest,
        company_slug: Option<&str>,
    ) -> Result<SiteMailCheck> {
        let path = api_path(
            format!(
                "{SITE_DOMAINS}/{}/mail-senders",
                percent_encode(domain_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mail_check_tolerates_null_lists_and_keeps_the_last_definite_result() {
        let check: SiteMailCheck = serde_json::from_str(
            r#"{"domainUuid":"d-1","state":"completed","senders":null,"snapshot":{
                "checkedAt":"2026-12-08T09:00:00Z","subjects":[
                {"host":"mx.example.com","checks":null},
                {"host":"mail1.example.com","address":"192.0.2.1","checks":[{"kind":"blocklist-psbl",
                 "result":"unknown","detail":"No answer","lastResult":"passed"}]}]}}"#,
        )
        .unwrap();
        assert!(check.senders.is_empty());
        let subjects = check.snapshot.unwrap().subjects;
        assert!(subjects[0].address.is_none() && subjects[0].checks.is_empty());
        let blocklist = &subjects[1].checks[0];
        assert_eq!(blocklist.kind, SiteMailCheckKind::BlocklistPsbl);
        assert_eq!(blocklist.result, SiteMailCheckResult::Unknown);
        assert_eq!(blocklist.last_result, Some(SiteMailCheckResult::Passed));

        let clear = serde_json::to_string(&SiteMailSendersRequest::default()).unwrap();
        assert_eq!(clear, r#"{"senders":[]}"#);
    }
}
