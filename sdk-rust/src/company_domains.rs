//! Company domains (Admin API `/api/v1/domains`): a domain a company proves it controls in DNS,
//! such as avantetravel.co.za, so every name under it works on apps, sign-in, reply email and Site
//! Insights without its own proof.
//!
//! Each call acts on the caller's company; a platform operator names another with `company_slug`.
//! The calls need `sites.manage`; [`crate::CustdClient::approve_company_domain`] and
//! [`crate::CustdClient::withdraw_company_domain_approval`] need `platform.sites.approve`.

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
/// A 409: a takeover found the company's own record missing from DNS now; nothing was taken.
pub const DOMAIN_PROOF_MISSING_CODE: &str = "domain_proof_missing";
/// A 409: another company holds names under the domain and none can be taken now.
pub const DOMAIN_TAKEOVER_REFUSED_CODE: &str = "domain_takeover_refused";

/// The holder's own record for the name is still published.
pub const TAKEOVER_REFUSAL_RECORD_PUBLISHED: &str = "record_published";
/// HaakCo staff proved the holder's domain, so no record says whether it still controls it; staff
/// can release it.
pub const TAKEOVER_REFUSAL_OPERATOR_PROVEN: &str = "operator_proven";
/// DNS could not be read; try again.
pub const TAKEOVER_REFUSAL_RESOLVER_UNAVAILABLE: &str = "resolver_unavailable";
