import { type ApiRequester, type RequestOptions } from "./request.js";
import type { SiteReport, SiteStatusPage } from "./shared-types.js";
/** Auth domain monitoring inventory. */
export type AuthDomainMonitoringInventory = {
    hosts: string[];
    retiredHosts: string[];
    pausedHosts: string[];
};
/** Discovery document. */
export type AppDiscoveryDocument = {
    apiBaseUrl: string;
    host: string;
    siteUuid: string;
    browserKey: string;
    environment: string;
    capabilities: string[];
    identityMode: AppDiscoveryDocumentIdentityMode;
    allowedOrigins: string[];
    appServerUrl?: string;
    nativeSignIn?: AppDiscoveryNativeSignIn;
    pageViewSchemaVersion?: string;
    signIn?: AppDiscoverySignIn;
};
/** Discovery document identity mode. */
export type AppDiscoveryDocumentIdentityMode = "cookieless" | "extended";
/** Discovery native sign in. */
export type AppDiscoveryNativeSignIn = {
    issuer: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    endSessionEndpoint: string;
    deviceEndpoint: string;
    clientId: string;
    audience: string;
    redirectUris: string[];
    customScheme?: string;
};
/** Discovery sign in. */
export type AppDiscoverySignIn = {
    issuer: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    endSessionEndpoint: string;
    clientId: string;
    audience: string;
    redirectUri: string;
    postLogoutRedirectUri: string;
};
/** Site status subscription request. */
export type SiteStatusSubscriptionRequest = {
    /** At most 254 characters. */
    email: string;
};
/** Site status subscription token. */
export type SiteStatusSubscriptionToken = {
    /** Token from the email. Secret: never log it. */
    token: string;
};
/** Calls that need no credential of their own. */
export declare class PublicReadClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List the sign-in domains to probe. */
    authDomainMonitoringInventory(monitoringKey: string, options?: RequestOptions): Promise<AuthDomainMonitoringInventory>;
    /**
     * Get a hosted application's discovery document.
     * @param host The hosted application's host name.
     */
    appDiscovery(host: string, options?: RequestOptions): Promise<AppDiscoveryDocument>;
    /**
     * Read a published status page.
     * @param key Key of a published status page.
     */
    statusPage(key: string, options?: RequestOptions): Promise<SiteStatusPage>;
    /**
     * Confirm a status email subscription.
     * @param key Key of a published status page.
     */
    confirmStatusPageSubscription(key: string, body: SiteStatusSubscriptionToken, options?: RequestOptions): Promise<void>;
    /**
     * Ask for status emails.
     * @param key Key of a published status page.
     */
    subscribeToStatusPage(key: string, body: SiteStatusSubscriptionRequest, options?: RequestOptions): Promise<void>;
    /**
     * Stop status emails.
     * @param key Key of a published status page.
     */
    unsubscribeFromStatusPage(key: string, body: SiteStatusSubscriptionToken, options?: RequestOptions): Promise<void>;
    /**
     * Open a shared site report.
     * @param token Token of a live share link.
     */
    sharedSiteReport(token: string, options?: RequestOptions): Promise<SiteReport>;
}
