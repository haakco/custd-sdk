import { type ApiRequester, type RequestOptions } from "./request.js";
import type { SiteAIConsentRequest, SiteAIKeyRequest, SiteAISettings, SiteAISettingsRequest } from "./shared-types.js";
/** Site ai owner redeem request. */
export type SiteAIOwnerRedeemRequest = {
    /** Single-use handoff code. Secret: never log it. */
    code: string;
};
/** Site ai owner settings response. */
export type SiteAIOwnerSettings = {
    /** The tenant this session covers. */
    tenantSlug: string;
    /** Send as X-Custd-Site-AI-Session with every change. */
    sessionBinding: string;
    /** The tenant's AI settings. */
    settings: SiteAISettings;
};
/** A site owner's own AI settings, opened with a single-use link. */
export declare class SiteAIOwnerCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Grant or revoke the owner's AI consent. */
    setConsent(body: SiteAIConsentRequest, options?: RequestOptions): Promise<SiteAISettings>;
    /** Add an AI provider key as the owner. */
    addKey(body: SiteAIKeyRequest, options?: RequestOptions): Promise<SiteAISettings>;
    /**
     * Delete an AI provider key as the owner.
     * @param keyUuid Provider key UUID.
     */
    removeKey(keyUuid: string, options?: RequestOptions): Promise<SiteAISettings>;
    /**
     * Check an AI key as the owner.
     * @param keyUuid Provider key UUID.
     */
    checkKey(keyUuid: string, options?: RequestOptions): Promise<SiteAISettings>;
    /** Read the owner's AI settings. */
    getSettings(options?: RequestOptions): Promise<SiteAIOwnerSettings>;
    /** Replace the owner's AI mode and cap. */
    setSettings(body: SiteAISettingsRequest, options?: RequestOptions): Promise<SiteAISettings>;
}
