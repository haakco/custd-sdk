import { type ApiRequester, type RequestOptions } from "./request.js";
import type { AppDiscoveryDocument, Dashboard, DashboardPanelQueryRequest, DashboardPanelQueryResult, SiteReport, SiteStatusPage } from "./shared-types.js";
/** Auth domain monitoring inventory. */
export type AuthDomainMonitoringInventory = {
    hosts: string[];
    retiredHosts: string[];
    pausedHosts: string[];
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
/** Share policy fields. */
export type SharedDashboardPolicy = {
    lockedVariables: Record<string, string>;
    allowRangeChange: boolean;
    expiresAt?: string;
    lockedRange?: string;
};
/** Shared dashboard response. */
export type SharedDashboard = {
    dashboard: Dashboard;
    policy: SharedDashboardPolicy;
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
    /** Resolve a public read-only shared dashboard by share token header. */
    sharedDashboard(shareToken: string, options?: RequestOptions): Promise<SharedDashboard>;
    /** Execute a panel belonging to a public read-only shared dashboard. */
    querySharedDashboardPanel(shareToken: string, panelUuid: string, body: DashboardPanelQueryRequest, options?: RequestOptions): Promise<DashboardPanelQueryResult>;
}
