import { type ApiRequester, type CompanyRequestOptions } from "./request.js";
import type { CompanyDomainRecord, DomainHoldingState, DomainHoldingSurface } from "./shared-types.js";
/** Company domain. */
export type CompanyDomain = {
    companyDomainUuid: string;
    /** The domain, lower case. It covers itself and every name under it. */
    name: string;
    state: CompanyDomainState;
    /** Publish this once; it covers every name under the domain. */
    record: CompanyDomainRecord;
    createdAt: string;
    /** What the last lookup saw when it did not find the record. */
    lastCheckFailure?: string;
    lastCheckedAt?: string;
    provenAt?: string;
    provenBy?: CompanyDomainProofMethod;
};
/** Company domain create request. */
export type CompanyDomainCreateRequest = {
    /** A domain or any name under it, such as www.example.co.za. At most 253 characters. */
    name: string;
    /** domain (default) covers every name; name proves only this one. */
    scope?: CompanyDomainScope;
};
/** domain (default) covers every name; name proves only this one. */
export declare const CompanyDomainScope: {
    readonly Domain: "domain";
    readonly Name: "name";
};
/** domain (default) covers every name; name proves only this one. */
export type CompanyDomainScope = (typeof CompanyDomainScope)[keyof typeof CompanyDomainScope];
/** Company domain list. */
export type CompanyDomainList = {
    domains: CompanyDomain[];
};
/** Company domain proven by. */
export declare const CompanyDomainProofMethod: {
    readonly DNS: "dns";
    readonly Operator: "operator";
};
/** Company domain proven by. */
export type CompanyDomainProofMethod = (typeof CompanyDomainProofMethod)[keyof typeof CompanyDomainProofMethod];
/** Company domain state. */
export declare const CompanyDomainState: {
    readonly Proven: "proven";
    readonly Unproven: "unproven";
};
/** Company domain state. */
export type CompanyDomainState = (typeof CompanyDomainState)[keyof typeof CompanyDomainState];
/** Domain takeover. */
export type DomainTakeover = {
    /** The caller's company domain. */
    domain: string;
    holdings: TakeoverHolding[];
};
/** Takeover holding. */
export type TakeoverHolding = {
    /** The exact name held, such as www.example.com. */
    name: string;
    /** The company that holds it. */
    companyName: string;
    surface: DomainHoldingSurface;
    state: DomainHoldingState;
    /** What stops working for the holder. */
    stops: string;
    /** What cannot be undone, if anything. */
    permanent?: string;
    refusal?: TakeoverRefusal;
    /** Why it cannot be taken now, and what to do. */
    refusalDetail?: string;
};
/** Takeover holding refusal. */
export declare const TakeoverRefusal: {
    readonly RecordPublished: "record_published";
    readonly OperatorProven: "operator_proven";
    readonly ResolverUnavailable: "resolver_unavailable";
};
/** Takeover holding refusal. */
export type TakeoverRefusal = (typeof TakeoverRefusal)[keyof typeof TakeoverRefusal];
/** Domains a company owns or has asked for. */
export declare class CompanyDomainAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Ask to prove a domain. */
    add(body: CompanyDomainCreateRequest, options?: CompanyRequestOptions): Promise<CompanyDomain>;
    /** List the company's domains. */
    list(options?: CompanyRequestOptions): Promise<CompanyDomainList>;
    /** Get a domain and its record. */
    get(domainUuid: string, options?: CompanyRequestOptions): Promise<CompanyDomain>;
    /** Remove a domain. */
    remove(domainUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /** Prove a domain on staff confirmation. */
    approve(domainUuid: string, options?: CompanyRequestOptions): Promise<CompanyDomain>;
    /** Withdraw a staff approval. */
    withdrawApproval(domainUuid: string, options?: CompanyRequestOptions): Promise<CompanyDomain>;
    /** Look the domain's record up now. */
    check(domainUuid: string, options?: CompanyRequestOptions): Promise<CompanyDomain>;
    /** Take over the names under a domain. */
    takeOver(domainUuid: string, options?: CompanyRequestOptions): Promise<DomainTakeover>;
    /** Preview taking over the names under a domain. */
    previewTakeover(domainUuid: string, options?: CompanyRequestOptions): Promise<DomainTakeover>;
}
