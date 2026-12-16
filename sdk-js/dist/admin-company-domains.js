/**
 * Company domains: a domain a company proves it controls in DNS, such as avantetravel.co.za, so
 * every name under it works on apps, sign-in, reply email and Site Insights without its own proof.
 * The routes live on the top-level /api/v1/domains surface and act on the caller's company; a
 * platform operator names another with `companySlug`.
 */
/** How much a new proof covers: the registrable domain (the default), or only the name given. */
export const CompanyDomainScope = { Domain: "domain", Name: "name" };
/** Whether a company domain is proven. */
export const CompanyDomainState = { Proven: "proven", Unproven: "unproven" };
/** How a company domain was proven: by its DNS record, or by staff. */
export const CompanyDomainProofMethod = { DNS: "dns", Operator: "operator" };
/** A 422: the name is not a full domain name. */
export const COMPANY_DOMAIN_NAME_INVALID_CODE = "company_domain_name_invalid";
/** A 422: the name is a shared ending such as co.za, which nobody owns. */
export const COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE = "company_domain_public_suffix";
/** A 422: the name is one of Custd's own. */
export const COMPANY_DOMAIN_PLATFORM_NAME_CODE = "company_domain_platform_name";
/** A 422: the scope is neither domain nor name. */
export const COMPANY_DOMAIN_SCOPE_INVALID_CODE = "company_domain_scope_invalid";
/** A 404: the company has no such domain. */
export const COMPANY_DOMAIN_NOT_FOUND_CODE = "company_domain_not_found";
/** A 409: the company's own record is not found in DNS now; nothing was taken. */
export const DOMAIN_PROOF_MISSING_CODE = "domain_proof_missing";
/** A 409: another company holds names under the domain and none can be taken now. */
export const DOMAIN_TAKEOVER_REFUSED_CODE = "domain_takeover_refused";
/**
 * Why one holding cannot be taken over now; absent means it can. `operator_proven` means HaakCo staff
 * proved the holder's domain, so staff can release it; `resolver_unavailable` means DNS could not be read.
 */
export const TakeoverRefusal = {
    RecordPublished: "record_published",
    OperatorProven: "operator_proven",
    ResolverUnavailable: "resolver_unavailable",
};
const domainsPath = "/domains";
/** Needs `sites.manage`; approve and withdrawApproval need `platform.sites.approve`. */
export class CompanyDomainAdminClient {
    constructor(request) {
        this.request = request;
    }
    list(options) {
        return this.send("GET", domainsPath, undefined, options);
    }
    /** Asks to prove a domain and returns the TXT record to publish; a domain the company has is returned as it is. */
    add(body, options) {
        return this.send("POST", domainsPath, body, options);
    }
    get(domainUuid, options) {
        return this.send("GET", domainPath(domainUuid), undefined, options);
    }
    /** Looks the record up now. A missing record is kept in lastCheckFailure and never unproves a proven domain. */
    check(domainUuid, options) {
        return this.send("POST", `${domainPath(domainUuid)}/check`, undefined, options);
    }
    /** Removes a domain. Names already in use keep working; new names under it need a proof again. */
    remove(domainUuid, options) {
        return this.send("DELETE", domainPath(domainUuid), undefined, options);
    }
    /** Proves a domain on staff confirmation, for a company that cannot publish to its DNS. */
    approve(domainUuid, options) {
        return this.send("POST", `${domainPath(domainUuid)}/approval`, undefined, options);
    }
    /** Withdraws a staff approval; a domain proven by its record stays proven. */
    withdrawApproval(domainUuid, options) {
        return this.send("DELETE", `${domainPath(domainUuid)}/approval`, undefined, options);
    }
    /** The names under the domain another company holds and whether each can be taken. It changes nothing. */
    previewTakeover(domainUuid, options) {
        return this.send("GET", `${domainPath(domainUuid)}/take-over`, undefined, options);
    }
    /**
     * Takes the names under the domain another company holds, when the domain's record is found in DNS
     * now and the holder's own record is gone. Holdings that cannot be taken carry a refusal; repeating a
     * takeover resumes one left part done.
     */
    takeOver(domainUuid, options) {
        return this.send("POST", `${domainPath(domainUuid)}/take-over`, undefined, options);
    }
    send(method, path, body, options) {
        const { companySlug, ...requestOptions } = options ?? {};
        const query = companySlug ? `?${new URLSearchParams({ companySlug }).toString()}` : "";
        return this.request(method, `${path}${query}`, body, requestOptions);
    }
}
function domainPath(domainUuid) {
    return `${domainsPath}/${encodeURIComponent(domainUuid)}`;
}
