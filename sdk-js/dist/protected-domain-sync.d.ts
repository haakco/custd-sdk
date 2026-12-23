import { type ApiRequester, type ApiResponder, type AppConditionalRead, type RequestOptions } from "./request.js";
import type { ProtectedDomain, ProtectedDomainSource } from "./shared-types.js";
/** Export. */
export type ProtectedDomainExport = {
    names: ProtectedDomainExportName[];
};
/** Exported name. */
export type ProtectedDomainExportName = {
    name: string;
    source: ProtectedDomainSource;
};
/** Partner create request. */
export type ProtectedDomainSyncAddRequest = {
    /** The name to protect, such as example.com. 3 to 253 characters. */
    name: string;
    /** Why; kept with the name and on the audit event. 1 to 512 characters. */
    reason: string;
    /** Opaque ID of the staff member, for the audit event. 1 to 128 characters. */
    staffReference: string;
};
/** Partner remove request. */
export type ProtectedDomainSyncRemoveRequest = {
    /** Why; kept on the audit event. 1 to 512 characters. */
    reason: string;
    /** Opaque ID of the staff member, for the audit event. 1 to 128 characters. */
    staffReference: string;
};
/** Keeps a client's own list of protected domains in step with Custd. */
export declare class ProtectedDomainSyncClient {
    private readonly request;
    private readonly respond;
    constructor(request: ApiRequester, respond: ApiResponder);
    /** Protect a name for another product's staff. */
    add(body: ProtectedDomainSyncAddRequest, options?: RequestOptions): Promise<ProtectedDomain>;
    /** Export every protected name. */
    export(etag?: string, options?: RequestOptions): Promise<AppConditionalRead<ProtectedDomainExport>>;
    /**
     * Stop protecting a name for another product's staff.
     * @param name The protected name.
     */
    remove(name: string, body: ProtectedDomainSyncRemoveRequest, options?: RequestOptions): Promise<void>;
}
