/**
 * Company domains: a domain a company proves it controls in DNS, such as avantetravel.co.za, so
 * every name under it works on apps, sign-in, reply email and Site Insights without its own proof.
 * The routes live on the top-level /api/v1/domains surface and act on the caller's company; a
 * platform operator names another with `companySlug`.
 */
import type { DomainHoldingState, DomainHoldingSurface } from "./admin-domain-releases.js";
import type { RequestOptions } from "./index.js";
/** How much a new proof covers: the registrable domain (the default), or only the name given. */
export declare const CompanyDomainScope: {
    readonly Domain: "domain";
    readonly Name: "name";
};
export type CompanyDomainScope = (typeof CompanyDomainScope)[keyof typeof CompanyDomainScope];
/** Whether a company domain is proven. */
export declare const CompanyDomainState: {
    readonly Proven: "proven";
    readonly Unproven: "unproven";
};
export type CompanyDomainState = (typeof CompanyDomainState)[keyof typeof CompanyDomainState];
/** How a company domain was proven: by its DNS record, or by staff. */
export declare const CompanyDomainProofMethod: {
    readonly DNS: "dns";
    readonly Operator: "operator";
};
export type CompanyDomainProofMethod = (typeof CompanyDomainProofMethod)[keyof typeof CompanyDomainProofMethod];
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
/**
 * Why one holding cannot be taken over now; absent means it can. `operator_proven` means HaakCo staff
 * proved the holder's domain, so staff can release it; `resolver_unavailable` means DNS could not be read.
 */
export declare const TakeoverRefusal: {
    readonly RecordPublished: "record_published";
    readonly OperatorProven: "operator_proven";
    readonly ResolverUnavailable: "resolver_unavailable";
};
export type TakeoverRefusal = (typeof TakeoverRefusal)[keyof typeof TakeoverRefusal];
/**
 * One name under the domain another company holds, and whether it can be taken. The holder is named by
 * its company name only; `stops` says what stops working for it and `permanent` what cannot be undone.
 */
export type TakeoverHolding = {
    name: string;
    companyName: string;
    surface: DomainHoldingSurface;
    state: DomainHoldingState;
    refusal?: TakeoverRefusal;
    refusalDetail?: string;
    stops: string;
    permanent?: string;
};
/** Every name under the company's domain another company holds: what a takeover would take, or took. */
export type DomainTakeover = {
    domain: string;
    holdings: TakeoverHolding[];
};
/** The one DNS record that proves a domain; `type` is always TXT. */
export type CompanyDomainRecord = {
    type: "TXT";
    name: string;
    value: string;
};
/**
 * A domain a company has proven, or asked to prove. `provenAt` and `provenBy` are set once it is
 * proven; `lastCheckFailure` says what the last lookup saw when it found no record.
 */
export type CompanyDomain = {
    companyDomainUuid: string;
    name: string;
    state: CompanyDomainState;
    provenAt?: string;
    provenBy?: CompanyDomainProofMethod;
    lastCheckedAt?: string;
    lastCheckFailure?: string;
    record: CompanyDomainRecord;
    createdAt: string;
};
/** Every domain of the company, by name. */
export type CompanyDomainList = {
    domains: CompanyDomain[];
};
/** `name` may be any name under the domain, such as www.example.co.za. */
export type CompanyDomainCreateRequest = {
    name: string;
    scope?: CompanyDomainScope;
};
/** `companySlug` lets a platform operator act on another company. */
export type CompanyDomainRequestOptions = RequestOptions & {
    companySlug?: string;
};
type NonAdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
/** Needs `sites.manage`; approve and withdrawApproval need `platform.sites.approve`. */
export declare class CompanyDomainAdminClient {
    private readonly request;
    constructor(request: NonAdminRequester);
    list(options?: CompanyDomainRequestOptions): Promise<CompanyDomainList>;
    /** Asks to prove a domain and returns the TXT record to publish; a domain the company has is returned as it is. */
    add(body: CompanyDomainCreateRequest, options?: CompanyDomainRequestOptions): Promise<CompanyDomain>;
    get(domainUuid: string, options?: CompanyDomainRequestOptions): Promise<CompanyDomain>;
    /** Looks the record up now. A missing record is kept in lastCheckFailure and never unproves a proven domain. */
    check(domainUuid: string, options?: CompanyDomainRequestOptions): Promise<CompanyDomain>;
    /** Removes a domain. Names already in use keep working; new names under it need a proof again. */
    remove(domainUuid: string, options?: CompanyDomainRequestOptions): Promise<void>;
    /** Proves a domain on staff confirmation, for a company that cannot publish to its DNS. */
    approve(domainUuid: string, options?: CompanyDomainRequestOptions): Promise<CompanyDomain>;
    /** Withdraws a staff approval; a domain proven by its record stays proven. */
    withdrawApproval(domainUuid: string, options?: CompanyDomainRequestOptions): Promise<CompanyDomain>;
    /** The names under the domain another company holds and whether each can be taken. It changes nothing. */
    previewTakeover(domainUuid: string, options?: CompanyDomainRequestOptions): Promise<DomainTakeover>;
    /**
     * Takes the names under the domain another company holds, when the domain's record is found in DNS
     * now and the holder's own record is gone. Holdings that cannot be taken carry a refusal; repeating a
     * takeover resumes one left part done.
     */
    takeOver(domainUuid: string, options?: CompanyDomainRequestOptions): Promise<DomainTakeover>;
    private send;
}
export {};
