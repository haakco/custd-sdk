/**
 * Protected domain names. A name in the site ranking, or one staff added, cannot be used by a
 * company until staff allow an exception. The operator client manages the names and exceptions; the
 * sync client keeps another product's copy of the names in step with Custd.
 */
/** A 404: staff do not protect the name, so a removal is already done. */
export declare const PROTECTED_DOMAIN_NOT_FOUND_CODE = "protected_domain_not_found";
/** A 409: only the ranking protects the name, so staff cannot remove it. */
export declare const PROTECTED_DOMAIN_RANKING_CODE = "protected_domain_ranking";
/** A 422: the name cannot be protected. */
export declare const PROTECTED_DOMAIN_NAME_INVALID_CODE = "protected_domain_name_invalid";
/** A 404: the exception does not exist or was withdrawn. */
export declare const PROTECTED_DOMAIN_EXCEPTION_NOT_FOUND_CODE = "protected_domain_exception_not_found";
/** A 422 on a customer surface: the domain is protected. */
export declare const DOMAIN_PROTECTED_CODE = "domain_protected";
/** A 503 on a customer surface: the domain could not be checked. */
export declare const DOMAIN_CHECK_UNAVAILABLE_CODE = "domain_check_unavailable";
