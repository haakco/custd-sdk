/** A next-actions read returns at most this many actions. */
export declare const SITE_NEXT_ACTIONS_MAX = 3;
/**
 * The kinds of SiteNextAction, in the order Custd ranks them. Custd may add kinds;
 * show one this SDK does not name by its title and why.
 */
export declare const SiteNextActionKind: {
    readonly Verify: "verify";
    readonly Outage: "outage";
    readonly Certificate: "certificate";
    readonly ReconnectSearch: "reconnect-search";
    readonly Finding: "finding";
    readonly FirstAuditPending: "first-audit-pending";
    readonly ConnectSearch: "connect-search";
};
/** Where an action is done. Custd may add places. */
export declare const SiteNextActionPlace: {
    readonly Ownership: "ownership";
    readonly Uptime: "uptime";
    readonly SearchSettings: "search-settings";
    readonly Audit: "audit";
    readonly Finding: "finding";
    readonly Page: "page";
};
/** What Custd cannot check yet. */
export declare const SiteNotChecked: {
    readonly Uptime: "uptime";
    readonly Audit: "audit";
    readonly Search: "search";
};
