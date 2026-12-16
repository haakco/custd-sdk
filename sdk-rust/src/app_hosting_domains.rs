//! The own domains of a project environment's app.
use serde::{Deserialize, Serialize};

use crate::api_path::NO_BODY;
use crate::app_hosting::{AppHostingEnvironment, app_hosting_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};
use crate::{Error, Result};

/// The domain to add. `target` is pages or server: the half of the app it serves.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDomainRequest {
    pub hostname: String,
    pub target: String,
}

/// One DNS record to add. `purpose` is ownership or routing.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDomainRecord {
    pub purpose: String,
    #[serde(rename = "type")]
    pub record_type: String,
    pub name: String,
    pub value: String,
}

/// One of the app's own domains, with the DNS records to add now. `state` is proof_needed,
/// dns_pending, https_pending, ready or removing. In proof_needed, `records` carries the company
/// domain's TXT record, which proves every name under it; it is empty when the record is not known
/// until the next check.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDomain {
    pub id: String,
    pub hostname: String,
    pub target: String,
    pub state: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub records: Vec<AppHostingDomainRecord>,
    pub main: bool,
    /// The company domain that covers the name, or the one to prove first.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub company_domain: Option<String>,
}

/// The app's own domains, oldest first.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHostingDomainList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub domains: Vec<AppHostingDomain>,
}

impl CustdClient {
    /// List the app's own domains.
    pub fn app_hosting_domains(&self, env: &AppHostingEnvironment) -> Result<AppHostingDomainList> {
        self.call(Method::Get, &app_hosting_path(env, "/domains")?, NO_BODY)
    }

    /// Add a domain. A name a proven company domain covers goes straight on to its routing
    /// records; otherwise it returns the company domain's TXT record, which proves every name
    /// under it.
    pub fn add_app_hosting_domain(
        &self,
        env: &AppHostingEnvironment,
        request: &AppHostingDomainRequest,
    ) -> Result<AppHostingDomain> {
        let path = app_hosting_path(env, "/domains")?;
        self.call(Method::Post, &path, Some(request))
    }

    /// Check a domain's DNS. Call it after each DNS change.
    pub fn check_app_hosting_domain(
        &self,
        env: &AppHostingEnvironment,
        domain_id: &str,
    ) -> Result<AppHostingDomain> {
        self.call(
            Method::Post,
            &domain_path(env, domain_id, "/check")?,
            NO_BODY,
        )
    }

    /// Make a ready domain the server's main address.
    pub fn make_app_hosting_domain_main(
        &self,
        env: &AppHostingEnvironment,
        domain_id: &str,
    ) -> Result<AppHostingDomain> {
        self.call(
            Method::Post,
            &domain_path(env, domain_id, "/main")?,
            NO_BODY,
        )
    }

    /// Stop sign-in on the domain at once and start removing it.
    pub fn remove_app_hosting_domain(
        &self,
        env: &AppHostingEnvironment,
        domain_id: &str,
    ) -> Result<()> {
        self.call(Method::Delete, &domain_path(env, domain_id, "")?, NO_BODY)
    }
}

fn domain_path(env: &AppHostingEnvironment, domain_id: &str, action: &str) -> Result<String> {
    let domain = domain_id.trim();
    if domain.is_empty() {
        return Err(Error::InvalidInput("app hosting domain needs an id".into()));
    }
    app_hosting_path(env, &format!("/domains/{}{action}", percent_encode(domain)))
}
