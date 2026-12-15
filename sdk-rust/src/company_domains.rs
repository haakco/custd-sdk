//! Company domains (Admin API `/api/v1/domains`): a domain a company proves it controls in DNS,
//! such as avantetravel.co.za, so every name under it works on apps, sign-in, reply email and Site
//! Insights without its own proof.
//!
//! Each call acts on the caller's company; a platform operator names another with `company_slug`.
//! The calls need `sites.manage`; [`CustdClient::approve_company_domain`] and
//! [`CustdClient::withdraw_company_domain_approval`] need `platform.sites.approve`.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

const DOMAINS: &str = "/api/v1/domains";

/// Prove the registrable domain, so one record covers every name under it. The default.
pub const COMPANY_DOMAIN_SCOPE_DOMAIN: &str = "domain";
/// Prove only the name given, for a company that cannot edit its parent's DNS.
pub const COMPANY_DOMAIN_SCOPE_NAME: &str = "name";

/// The domain is proven.
pub const COMPANY_DOMAIN_STATE_PROVEN: &str = "proven";
/// The domain's record has not been found yet.
pub const COMPANY_DOMAIN_STATE_UNPROVEN: &str = "unproven";

/// Proven by its DNS record.
pub const COMPANY_DOMAIN_PROOF_METHOD_DNS: &str = "dns";
/// Proven on staff confirmation.
pub const COMPANY_DOMAIN_PROOF_METHOD_OPERATOR: &str = "operator";

/// A 422: the name is not a full domain name.
pub const COMPANY_DOMAIN_NAME_INVALID_CODE: &str = "company_domain_name_invalid";
/// A 422: the name is a shared ending such as co.za, which nobody owns.
pub const COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE: &str = "company_domain_public_suffix";
/// A 422: the name is one of Custd's own.
pub const COMPANY_DOMAIN_PLATFORM_NAME_CODE: &str = "company_domain_platform_name";
/// A 422: the scope is neither domain nor name.
pub const COMPANY_DOMAIN_SCOPE_INVALID_CODE: &str = "company_domain_scope_invalid";
/// A 404: the company has no such domain.
pub const COMPANY_DOMAIN_NOT_FOUND_CODE: &str = "company_domain_not_found";

/// The one DNS record that proves a domain; `type` is always TXT.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CompanyDomainRecord {
    pub r#type: String,
    pub name: String,
    pub value: String,
}

/// A domain a company has proven, or asked to prove. `state` is [`COMPANY_DOMAIN_STATE_PROVEN`]
/// or [`COMPANY_DOMAIN_STATE_UNPROVEN`]; `proven_at` and `proven_by` are set once it is proven, and
/// `last_check_failure` says what the last lookup saw when it found no record.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanyDomain {
    pub company_domain_uuid: String,
    pub name: String,
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proven_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proven_by: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_checked_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_check_failure: Option<String>,
    pub record: CompanyDomainRecord,
    pub created_at: String,
}

/// Every domain of the company, by name.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanyDomainList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub domains: Vec<CompanyDomain>,
}

/// Asks to prove a domain. `name` may be any name under it, such as www.example.co.za; a `None`
/// `scope` uses the server's default, [`COMPANY_DOMAIN_SCOPE_DOMAIN`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanyDomainCreateRequest {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scope: Option<String>,
}

fn domain_path(domain_uuid: &str, suffix: &str, company_slug: Option<&str>) -> String {
    api_path(
        format!("{DOMAINS}/{}{suffix}", percent_encode(domain_uuid)),
        &[],
        company_slug,
    )
}

impl CustdClient {
    /// List the company's domains, by name.
    pub fn list_company_domains(&self, company_slug: Option<&str>) -> Result<CompanyDomainList> {
        let path = api_path(DOMAINS.to_owned(), &[], company_slug);
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Ask to prove a domain and return the TXT record to publish. A domain the company already has
    /// is returned as it is.
    pub fn add_company_domain(
        &self,
        request: &CompanyDomainCreateRequest,
        company_slug: Option<&str>,
    ) -> Result<CompanyDomain> {
        let path = api_path(DOMAINS.to_owned(), &[], company_slug);
        self.call(Method::Post, &path, Some(request))
    }

    /// Get one domain and its record.
    pub fn get_company_domain(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<CompanyDomain> {
        let path = domain_path(domain_uuid, "", company_slug);
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Look the domain's record up now. A missing record never unproves a proven domain.
    pub fn check_company_domain(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<CompanyDomain> {
        let path = domain_path(domain_uuid, "/check", company_slug);
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Remove a domain. Names already in use keep working; new names under it need a proof again.
    pub fn remove_company_domain(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<()> {
        let path = domain_path(domain_uuid, "", company_slug);
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Prove a domain on staff confirmation, for a company that cannot publish to its DNS.
    pub fn approve_company_domain(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<CompanyDomain> {
        let path = domain_path(domain_uuid, "/approval", company_slug);
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Withdraw a staff approval; a domain proven by its record stays proven.
    pub fn withdraw_company_domain_approval(
        &self,
        domain_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<CompanyDomain> {
        let path = domain_path(domain_uuid, "/approval", company_slug);
        self.call(Method::Delete, &path, NO_BODY)
    }
}
