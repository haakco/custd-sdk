//! Protected domain names (Admin API): the platform operator's control of names and exceptions, and
//! the routes that keep another product's copy of the names in step with Custd.
//!
//! The operator calls need `platform.protected_domains.manage`. A machine credential needs
//! `protected_domains.read` for [`CustdClient::export_protected_domains`] and
//! `protected_domains.write` for the two `sync_` changes.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::app::Conditional;
use crate::client::{CustdClient, decode};
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

const DOMAINS: &str = "/api/v1/admin/protected-domains";
const EXCEPTIONS: &str = "/api/v1/admin/protected-domain-exceptions";
const SYNC: &str = "/api/v1/protected-domains";

/// The name is in the imported site ranking.
pub const PROTECTED_DOMAIN_SOURCE_RANKING: &str = "ranking";
/// Staff added the name.
pub const PROTECTED_DOMAIN_SOURCE_OPERATOR: &str = "operator";

/// A 404: staff do not protect the name, so a removal is already done.
pub const PROTECTED_DOMAIN_NOT_FOUND_CODE: &str = "protected_domain_not_found";
/// A 409: only the ranking protects the name, so staff cannot remove it.
pub const PROTECTED_DOMAIN_RANKING_CODE: &str = "protected_domain_ranking";
/// A 422: the name cannot be protected.
pub const PROTECTED_DOMAIN_NAME_INVALID_CODE: &str = "protected_domain_name_invalid";
/// A 404: the exception does not exist or was withdrawn.
pub const PROTECTED_DOMAIN_EXCEPTION_NOT_FOUND_CODE: &str = "protected_domain_exception_not_found";
/// A 422 on a customer surface: the domain is protected.
pub const DOMAIN_PROTECTED_CODE: &str = "domain_protected";
/// A 503 on a customer surface: the domain could not be checked.
pub const DOMAIN_CHECK_UNAVAILABLE_CODE: &str = "domain_check_unavailable";

/// One protected name. `source` is [`PROTECTED_DOMAIN_SOURCE_RANKING`] or
/// [`PROTECTED_DOMAIN_SOURCE_OPERATOR`]; `reason` is empty for a ranking name.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomain {
    pub protected_domain_uuid: String,
    pub name: String,
    pub source: String,
    pub reason: String,
    pub created_at: String,
}

/// One page of protected names, sorted by name; `total` counts every match.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub protected_domains: Vec<ProtectedDomain>,
    pub total: i64,
}

/// `search` matches part of a name; an unset field uses the server's default.
#[derive(Debug, Clone, Default)]
pub struct ProtectedDomainListQuery {
    pub search: Option<String>,
    pub source: Option<String>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainAddRequest {
    pub name: String,
    pub reason: String,
}

/// A company allowed to use a protected name.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainException {
    pub exception_uuid: String,
    pub company_slug: String,
    pub company_name: String,
    pub name: String,
    pub reason: String,
    pub created_at: String,
}

/// One page of exceptions; `total` counts every match.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainExceptionList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub exceptions: Vec<ProtectedDomainException>,
    pub total: i64,
}

/// `search` matches part of the name, company slug or company name; an unset field uses the
/// server's default.
#[derive(Debug, Clone, Default)]
pub struct ProtectedDomainExceptionListQuery {
    pub search: Option<String>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainExceptionRequest {
    pub company_slug: String,
    pub name: String,
    pub reason: String,
}

/// A company name in use that the protected name `protected_by` covers. `surface` is `site`,
/// `sign_in`, `reply_email` or `app`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainHeldName {
    pub company_slug: String,
    pub company_name: String,
    pub surface: String,
    pub name: String,
    pub protected_by: String,
}

/// Every company name in use that a protected name covers.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainHeldNameList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub held_names: Vec<ProtectedDomainHeldName>,
}

/// One exported name. A name held by both sources appears once per source.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainExportName {
    pub name: String,
    pub source: String,
}

/// The whole protected list. Treat an export with no names as a failed pull.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainExport {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub names: Vec<ProtectedDomainExportName>,
}

/// `staff_reference` is the product's own opaque staff identifier, never an email address.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainSyncAddRequest {
    pub name: String,
    pub reason: String,
    pub staff_reference: String,
}

/// `staff_reference` is the product's own opaque staff identifier, never an email address.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectedDomainSyncRemoveRequest {
    pub reason: String,
    pub staff_reference: String,
}

#[derive(Serialize)]
struct Reason<'a> {
    reason: &'a str,
}

impl CustdClient {
    /// List protected names.
    pub fn list_protected_domains(
        &self,
        query: &ProtectedDomainListQuery,
    ) -> Result<ProtectedDomainList> {
        let path = api_path(
            DOMAINS.to_owned(),
            &[
                ("search", query.search.clone()),
                ("source", query.source.clone()),
                ("limit", query.limit.map(|n| n.to_string())),
                ("offset", query.offset.map(|n| n.to_string())),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Protect a name. Repeating it returns the existing name.
    pub fn add_protected_domain(
        &self,
        request: &ProtectedDomainAddRequest,
    ) -> Result<ProtectedDomain> {
        self.call(Method::Post, DOMAINS, Some(request))
    }

    /// Stop protecting a name staff added; a ranking name is refused.
    pub fn remove_protected_domain(&self, protected_domain_uuid: &str, reason: &str) -> Result<()> {
        let path = format!("{DOMAINS}/{}", percent_encode(protected_domain_uuid));
        self.call(Method::Delete, &path, Some(&Reason { reason }))
    }

    /// List the names companies already use that a protected name covers.
    pub fn list_protected_domain_held_names(&self) -> Result<ProtectedDomainHeldNameList> {
        self.call(Method::Get, &format!("{DOMAINS}/held"), NO_BODY)
    }

    /// List the companies allowed to use a protected name.
    pub fn list_protected_domain_exceptions(
        &self,
        query: &ProtectedDomainExceptionListQuery,
    ) -> Result<ProtectedDomainExceptionList> {
        let path = api_path(
            EXCEPTIONS.to_owned(),
            &[
                ("search", query.search.clone()),
                ("limit", query.limit.map(|n| n.to_string())),
                ("offset", query.offset.map(|n| n.to_string())),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Let a company use a protected name. Repeating it returns the existing exception.
    pub fn allow_protected_domain_exception(
        &self,
        request: &ProtectedDomainExceptionRequest,
    ) -> Result<ProtectedDomainException> {
        self.call(Method::Post, EXCEPTIONS, Some(request))
    }

    /// Withdraw a company's exception.
    pub fn withdraw_protected_domain_exception(
        &self,
        exception_uuid: &str,
        reason: &str,
    ) -> Result<()> {
        let path = format!("{EXCEPTIONS}/{}", percent_encode(exception_uuid));
        self.call(Method::Delete, &path, Some(&Reason { reason }))
    }

    /// Read the whole protected list for another product's copy. With the last export's ETag an
    /// unchanged list is [`Conditional::NotModified`].
    pub fn export_protected_domains(
        &self,
        etag: Option<&str>,
    ) -> Result<Conditional<ProtectedDomainExport>> {
        let headers: Vec<_> = etag
            .map(|etag| ("If-None-Match", etag))
            .into_iter()
            .collect();
        let response =
            self.send_bytes_with_headers(Method::Get, &format!("{SYNC}/export"), &headers, None)?;
        if response.status == 304 {
            return Ok(Conditional::NotModified);
        }
        Ok(Conditional::Modified {
            etag: response.header("etag").map(str::to_owned),
            value: decode(&response.body)?,
        })
    }

    /// Protect a name from another product. Repeating it returns the existing name.
    pub fn sync_add_protected_domain(
        &self,
        request: &ProtectedDomainSyncAddRequest,
    ) -> Result<ProtectedDomain> {
        self.call(Method::Post, SYNC, Some(request))
    }

    /// Stop protecting a name staff added, from another product.
    /// [`PROTECTED_DOMAIN_NOT_FOUND_CODE`] means it is already removed and
    /// [`PROTECTED_DOMAIN_RANKING_CODE`] that only the ranking protects it.
    pub fn sync_remove_protected_domain(
        &self,
        name: &str,
        request: &ProtectedDomainSyncRemoveRequest,
    ) -> Result<()> {
        let path = format!("{SYNC}/{}", percent_encode(name));
        self.call(Method::Delete, &path, Some(request))
    }
}
