/**
 * Company domains: a domain a company proves it controls in DNS, such as avantetravel.co.za, so
 * every name under it works on apps, sign-in, reply email and Site Insights without its own proof.
 * The routes live on the top-level /api/v1/domains surface and act on the caller's company; a
 * platform operator names another with `companySlug`.
 */
/** A 422: the name is not a full domain name. */
export declare const COMPANY_DOMAIN_NAME_INVALID_CODE = "company_domain_name_invalid";
/** A 422: the name is a shared ending such as co.za, which nobody owns. */
export declare const COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE = "company_domain_public_suffix";
/** A 422: the name is one of Custd's own. */
export declare const COMPANY_DOMAIN_PLATFORM_NAME_CODE = "company_domain_platform_name";
/** A 422: the scope is neither domain nor name. */
export declare const COMPANY_DOMAIN_SCOPE_INVALID_CODE = "company_domain_scope_invalid";
/** A 404: the company has no such domain. */
export declare const COMPANY_DOMAIN_NOT_FOUND_CODE = "company_domain_not_found";
/** A 409: the company's own record is not found in DNS now; nothing was taken. */
export declare const DOMAIN_PROOF_MISSING_CODE = "domain_proof_missing";
/** A 409: another company holds names under the domain and none can be taken now. */
export declare const DOMAIN_TAKEOVER_REFUSED_CODE = "domain_takeover_refused";
