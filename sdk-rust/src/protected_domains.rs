//! Another product's copy of the protected domain names, and the values and problem codes of protected
//! domains. The export needs `protected_domains.read`.

use crate::app::Conditional;
use crate::client::{CustdClient, decode};
use crate::transport::Method;
use crate::{ProtectedDomainExport, Result};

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

impl CustdClient {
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
}
