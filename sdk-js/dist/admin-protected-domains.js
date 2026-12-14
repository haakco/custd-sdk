/**
 * Protected domain names. A name in the site ranking, or one staff added, cannot be used by a
 * company until staff allow an exception. The operator client manages the names and exceptions; the
 * sync client keeps another product's copy of the names in step with Custd.
 */
/** Why a name is protected: it is in the imported site ranking, or staff added it. */
export const ProtectedDomainSource = { Ranking: "ranking", Operator: "operator" };
/** Where a company uses a held name. */
export const ProtectedDomainSurface = {
    Site: "site",
    SignIn: "sign_in",
    ReplyEmail: "reply_email",
    App: "app",
};
/** A 404: staff do not protect the name, so a removal is already done. */
export const PROTECTED_DOMAIN_NOT_FOUND_CODE = "protected_domain_not_found";
/** A 409: only the ranking protects the name, so staff cannot remove it. */
export const PROTECTED_DOMAIN_RANKING_CODE = "protected_domain_ranking";
/** A 422: the name cannot be protected. */
export const PROTECTED_DOMAIN_NAME_INVALID_CODE = "protected_domain_name_invalid";
/** A 404: the exception does not exist or was withdrawn. */
export const PROTECTED_DOMAIN_EXCEPTION_NOT_FOUND_CODE = "protected_domain_exception_not_found";
/** A 422 on a customer surface: the domain is protected. */
export const DOMAIN_PROTECTED_CODE = "domain_protected";
/** A 503 on a customer surface: the domain could not be checked. */
export const DOMAIN_CHECK_UNAVAILABLE_CODE = "domain_check_unavailable";
const domainsPath = "/protected-domains";
const exceptionsPath = "/protected-domain-exceptions";
/** The platform operator's control; needs `platform.protected_domains.manage`. */
export class ProtectedDomainAdminClient {
    constructor(request) {
        this.request = request;
    }
    list(query = {}, options) {
        return this.request("GET", `${domainsPath}${queryString(query)}`, undefined, options);
    }
    /** Protects a name. Repeating it returns the existing name. */
    add(body, options) {
        return this.request("POST", domainsPath, body, options);
    }
    /** Stops protecting a name staff added; a ranking name is refused. */
    remove(protectedDomainUuid, reason, options) {
        return this.request("DELETE", `${domainsPath}/${encodeURIComponent(protectedDomainUuid)}`, { reason }, options);
    }
    /** Lists the names companies already use that a protected name covers. */
    listHeldNames(options) {
        return this.request("GET", `${domainsPath}/held`, undefined, options);
    }
    listExceptions(query = {}, options) {
        return this.request("GET", `${exceptionsPath}${queryString(query)}`, undefined, options);
    }
    /** Lets a company use a protected name. Repeating it returns the existing exception. */
    allowException(body, options) {
        return this.request("POST", exceptionsPath, body, options);
    }
    withdrawException(exceptionUuid, reason, options) {
        return this.request("DELETE", `${exceptionsPath}/${encodeURIComponent(exceptionUuid)}`, { reason }, options);
    }
}
/** Needs `protected_domains.read` to export and `protected_domains.write` to change. */
export class ProtectedDomainSyncClient {
    constructor(request, conditional) {
        this.request = request;
        this.conditional = conditional;
    }
    /** Reads the whole protected list; with the last export's ETag an unchanged list is `not_modified`. */
    export(etag, options) {
        return this.conditional(`${domainsPath}/export`, etag, options);
    }
    /** Protects a name. Repeating it returns the existing name. */
    add(body, options) {
        return this.request("POST", domainsPath, body, options);
    }
    /**
     * Stops protecting a name staff added. PROTECTED_DOMAIN_NOT_FOUND_CODE means it is already removed
     * and PROTECTED_DOMAIN_RANKING_CODE that only the ranking protects it.
     */
    remove(name, body, options) {
        return this.request("DELETE", `${domainsPath}/${encodeURIComponent(name)}`, body, options);
    }
}
function queryString(query) {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) {
        if (value !== undefined && value !== "")
            params.set(name, String(value));
    }
    return params.size > 0 ? `?${params.toString()}` : "";
}
