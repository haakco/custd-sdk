import { type ApiRequester, type RequestOptions } from "./request.js";
/** Environment policy. */
export type EnvironmentPolicy = {
    autoCreateEnvironments: boolean;
    definitionPresent: boolean;
    definitionEnabled: boolean;
    activeValueLimit: number;
    activeCount: number;
    activeValues: string[];
    disabledValues: string[];
    reasons: EnvironmentPolicyReason[];
};
/** Environment policy reason. */
export type EnvironmentPolicyReason = {
    code: string;
    summary: string;
    remedy: string;
};
/** Environment policy update request. */
export type EnvironmentPolicyUpdateRequest = {
    autoCreateEnvironments: boolean;
};
/** What each kind of environment allows. */
export declare class EnvironmentPolicyAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Get the environment policy. */
    get(companySlug?: string, options?: RequestOptions): Promise<EnvironmentPolicy>;
    /** Update the environment policy. */
    update(body: EnvironmentPolicyUpdateRequest, companySlug?: string, options?: RequestOptions): Promise<EnvironmentPolicy>;
}
