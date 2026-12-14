/**
 * Protected domain names. A name in the site ranking, or one staff added, cannot be used by a
 * company until staff allow an exception. The operator client manages the names and exceptions; the
 * sync client keeps another product's copy of the names in step with Custd.
 */
import type { AppConditionalRead } from "./app-items.js";
import type { RequestOptions } from "./index.js";
/** Why a name is protected: it is in the imported site ranking, or staff added it. */
export declare const ProtectedDomainSource: {
    readonly Ranking: "ranking";
    readonly Operator: "operator";
};
export type ProtectedDomainSource = (typeof ProtectedDomainSource)[keyof typeof ProtectedDomainSource];
/** Where a company uses a held name. */
export declare const ProtectedDomainSurface: {
    readonly Site: "site";
    readonly SignIn: "sign_in";
    readonly ReplyEmail: "reply_email";
    readonly App: "app";
};
export type ProtectedDomainSurface = (typeof ProtectedDomainSurface)[keyof typeof ProtectedDomainSurface];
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
/** One protected name; `reason` is empty for a ranking name. */
export type ProtectedDomain = {
    protectedDomainUuid: string;
    name: string;
    source: ProtectedDomainSource;
    reason: string;
    createdAt: string;
};
/** One page, sorted by name; `total` counts every match. */
export type ProtectedDomainList = {
    protectedDomains: ProtectedDomain[];
    total: number;
};
/** `search` matches part of a name. */
export type ProtectedDomainListQuery = {
    search?: string;
    source?: ProtectedDomainSource;
    limit?: number;
    offset?: number;
};
export type ProtectedDomainAddRequest = {
    name: string;
    reason: string;
};
/** A company allowed to use a protected name. */
export type ProtectedDomainException = {
    exceptionUuid: string;
    companySlug: string;
    companyName: string;
    name: string;
    reason: string;
    createdAt: string;
};
export type ProtectedDomainExceptionList = {
    exceptions: ProtectedDomainException[];
    total: number;
};
/** `search` matches part of the name, company slug or company name. */
export type ProtectedDomainExceptionListQuery = {
    search?: string;
    limit?: number;
    offset?: number;
};
export type ProtectedDomainExceptionRequest = {
    companySlug: string;
    name: string;
    reason: string;
};
/** A company name in use that the protected name `protectedBy` covers. */
export type ProtectedDomainHeldName = {
    companySlug: string;
    companyName: string;
    surface: ProtectedDomainSurface;
    name: string;
    protectedBy: string;
};
export type ProtectedDomainHeldNameList = {
    heldNames: ProtectedDomainHeldName[];
};
/** A name held by both sources appears once per source. */
export type ProtectedDomainExportName = {
    name: string;
    source: ProtectedDomainSource;
};
/** The whole protected list. Treat an export with no names as a failed pull. */
export type ProtectedDomainExport = {
    names: ProtectedDomainExportName[];
};
/** `staffReference` is the product's own opaque staff identifier, never an email address. */
export type ProtectedDomainSyncAddRequest = {
    name: string;
    reason: string;
    staffReference: string;
};
/** `staffReference` is the product's own opaque staff identifier, never an email address. */
export type ProtectedDomainSyncRemoveRequest = {
    reason: string;
    staffReference: string;
};
type AdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
export type ConditionalRequester = <T>(path: string, etag: string | undefined, options?: RequestOptions) => Promise<AppConditionalRead<T>>;
/** The platform operator's control; needs `platform.protected_domains.manage`. */
export declare class ProtectedDomainAdminClient {
    private readonly request;
    constructor(request: AdminRequester);
    list(query?: ProtectedDomainListQuery, options?: RequestOptions): Promise<ProtectedDomainList>;
    /** Protects a name. Repeating it returns the existing name. */
    add(body: ProtectedDomainAddRequest, options?: RequestOptions): Promise<ProtectedDomain>;
    /** Stops protecting a name staff added; a ranking name is refused. */
    remove(protectedDomainUuid: string, reason: string, options?: RequestOptions): Promise<void>;
    /** Lists the names companies already use that a protected name covers. */
    listHeldNames(options?: RequestOptions): Promise<ProtectedDomainHeldNameList>;
    listExceptions(query?: ProtectedDomainExceptionListQuery, options?: RequestOptions): Promise<ProtectedDomainExceptionList>;
    /** Lets a company use a protected name. Repeating it returns the existing exception. */
    allowException(body: ProtectedDomainExceptionRequest, options?: RequestOptions): Promise<ProtectedDomainException>;
    withdrawException(exceptionUuid: string, reason: string, options?: RequestOptions): Promise<void>;
}
/** Needs `protected_domains.read` to export and `protected_domains.write` to change. */
export declare class ProtectedDomainSyncClient {
    private readonly request;
    private readonly conditional;
    constructor(request: AdminRequester, conditional: ConditionalRequester);
    /** Reads the whole protected list; with the last export's ETag an unchanged list is `not_modified`. */
    export(etag?: string, options?: RequestOptions): Promise<AppConditionalRead<ProtectedDomainExport>>;
    /** Protects a name. Repeating it returns the existing name. */
    add(body: ProtectedDomainSyncAddRequest, options?: RequestOptions): Promise<ProtectedDomain>;
    /**
     * Stops protecting a name staff added. PROTECTED_DOMAIN_NOT_FOUND_CODE means it is already removed
     * and PROTECTED_DOMAIN_RANKING_CODE that only the ranking protects it.
     */
    remove(name: string, body: ProtectedDomainSyncRemoveRequest, options?: RequestOptions): Promise<void>;
}
export {};
