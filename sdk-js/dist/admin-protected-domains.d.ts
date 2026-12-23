import { type ApiRequester, type RequestOptions } from "./request.js";
import type { ProtectedDomain, ProtectedDomainSource } from "./shared-types.js";
/** Held name. */
export type ProtectedDomainHeldName = {
    companySlug: string;
    companyName: string;
    /** Where the company uses the name. */
    surface: ProtectedDomainSurface;
    name: string;
    /** The protected name that covers it. */
    protectedBy: string;
};
/** Held name list. */
export type ProtectedDomainHeldNameList = {
    heldNames: ProtectedDomainHeldName[];
};
/** Where the company uses the name. */
export declare const ProtectedDomainSurface: {
    readonly Site: "site";
    readonly SignIn: "sign_in";
    readonly ReplyEmail: "reply_email";
    readonly App: "app";
};
/** Where the company uses the name. */
export type ProtectedDomainSurface = (typeof ProtectedDomainSurface)[keyof typeof ProtectedDomainSurface];
/** Protected domain create request. */
export type ProtectedDomainAddRequest = {
    /** The name to protect, such as example.com. 3 to 253 characters. */
    name: string;
    /** Why; kept with the name and on the audit event. 1 to 512 characters. */
    reason: string;
};
/** Protected domain exception. */
export type ProtectedDomainException = {
    exceptionUuid: string;
    companySlug: string;
    companyName: string;
    name: string;
    reason: string;
    createdAt: string;
};
/** Protected domain exception create request. */
export type ProtectedDomainExceptionRequest = {
    /** At least 1 character. */
    companySlug: string;
    /** The name to allow; it covers everything under it. 3 to 253 characters. */
    name: string;
    /** Why; kept with the exception and on the audit event. 1 to 512 characters. */
    reason: string;
};
/** Protected domain exception list. */
export type ProtectedDomainExceptionList = {
    exceptions: ProtectedDomainException[];
    /** Exceptions matching the search before paging. */
    total: number;
};
/** Protected domain list. */
export type ProtectedDomainList = {
    protectedDomains: ProtectedDomain[];
    /** Names matching the filters before paging. */
    total: number;
};
/** What `list` asks for. */
export type ProtectedDomainListQuery = {
    /** Part of a name. */
    search?: string;
    /** Only names from this source. */
    source?: ProtectedDomainSource;
    /** Rows in the page. 1 to 200. Default 50. */
    limit?: number;
    /** Rows to skip. At least 0. Default 0. */
    offset?: number;
};
/** What `listExceptions` asks for. */
export type ProtectedDomainExceptionListQuery = {
    /** Part of a name, company slug or company name. */
    search?: string;
    /** Rows in the page. 1 to 200. Default 50. */
    limit?: number;
    /** Rows to skip. At least 0. Default 0. */
    offset?: number;
};
/** Domains nobody may claim, and the exceptions. */
export declare class ProtectedDomainAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Protect a name. */
    add(body: ProtectedDomainAddRequest, options?: RequestOptions): Promise<ProtectedDomain>;
    /** List protected names. */
    list(query?: ProtectedDomainListQuery, options?: RequestOptions): Promise<ProtectedDomainList>;
    /** List names companies already hold that are now protected. */
    listHeldNames(options?: RequestOptions): Promise<ProtectedDomainHeldNameList>;
    /**
     * Stop protecting a name staff added.
     * @param reason Why; kept on the audit event. 1 to 512 characters.
     */
    remove(uuid: string, reason: string, options?: RequestOptions): Promise<void>;
    /** Allow one company a protected name. */
    allowException(body: ProtectedDomainExceptionRequest, options?: RequestOptions): Promise<ProtectedDomainException>;
    /** List companies allowed a protected name. */
    listExceptions(query?: ProtectedDomainExceptionListQuery, options?: RequestOptions): Promise<ProtectedDomainExceptionList>;
    /**
     * Withdraw a company's exception.
     * @param reason Why; kept on the audit event. 1 to 512 characters.
     */
    withdrawException(uuid: string, reason: string, options?: RequestOptions): Promise<void>;
}
