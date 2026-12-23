import type { SiteAIOwnerHandoff } from "./admin-site-domain-calls.js";
import type { RequestOptions } from "./request.js";
import { SiteAIOwnerCalls, type SiteAIOwnerSettings } from "./site-ai-owner-calls.js";
/** How the session sends requests and turns a refused response into the client's request error. */
export type SiteAIOwnerTransport = {
    fetch: typeof fetch;
    failure: (response: Response) => Promise<Error>;
};
/**
 * A signed-in AI settings session for one tenant, valid for ten minutes after redeeming. Open one with
 * CustdClient.redeemSiteAIOwnerHandoff.
 */
export declare class SiteAIOwnerSession extends SiteAIOwnerCalls {
    private readonly transport;
    private readonly origin;
    private readonly handle;
    private binding;
    constructor(transport: SiteAIOwnerTransport, origin: string, handle: string);
    /** Reads the session tenant's AI settings and refreshes the write binding. */
    getSettings(options?: RequestOptions): Promise<SiteAIOwnerSettings>;
    private send;
}
/** Opens an owner session from a handoff. hubOrigin is the broker's registered hub origin. */
export declare function redeemSiteAIOwnerHandoff(transport: SiteAIOwnerTransport, handoff: SiteAIOwnerHandoff, hubOrigin: string, options?: RequestOptions): Promise<SiteAIOwnerSession>;
