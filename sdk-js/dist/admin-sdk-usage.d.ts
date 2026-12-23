import { type ApiRequester, type RequestOptions } from "./request.js";
/** Sdk usage item. */
export type SdkUsageItem = {
    sdk: string;
    version: string;
    state: string;
    requests: number;
    firstSeenAt: string;
    lastSeenAt: string;
    deprecation?: SdkVersionDeprecation;
};
/** Sdk usage list response. */
export type SdkUsageListResponse = {
    items: SdkUsageItem[];
};
/** Sdk version deprecation. */
export type SdkVersionDeprecation = {
    sdk: string;
    versionScope: string;
    deprecatedAt: string;
    markedBy: string;
    note: string;
    recommendedVersion: string;
};
/** Sdk version deprecation request. */
export type SdkVersionDeprecationRequest = {
    note?: string;
    recommendedVersion?: string;
};
/** Which SDK versions call Custd, and which are deprecated. */
export declare class SdkUsageAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List SDK usage. */
    list(options?: RequestOptions): Promise<SdkUsageListResponse>;
    /** Mark an SDK version deprecated. */
    putDeprecation(sdk: string, versionScope: string, body: SdkVersionDeprecationRequest, options?: RequestOptions): Promise<SdkVersionDeprecation>;
    /** Clear an SDK version deprecation. */
    deleteDeprecation(sdk: string, versionScope: string, options?: RequestOptions): Promise<void>;
}
