import { type ApiRequester, type CompanyRequestOptions, type RequestOptions } from "./request.js";
/** Audit change. */
export type AdminAuditChange = {
    field: string;
    /** New value: a string, number or boolean. Omitted when there is none. */
    after?: unknown;
    /** Earlier value: a string, number or boolean. Omitted when there was none. */
    before?: unknown;
};
/** Audit domain history. */
export type AdminAuditDomainHistory = {
    source: string;
    sourceId: string;
    createdAt: string;
    action?: string;
    currentState?: string;
    previousState?: string;
    resourceId?: string;
    resourceType?: string;
    state?: string;
    streamVersion?: number;
};
/** Audit event. */
export type AdminAuditEvent = {
    eventId: string;
    tenantSlug: string;
    actorKind: string;
    action: string;
    resourceType: string;
    createdAt: string;
    outcome: AdminAuditOutcome;
    actorDisplayName: string;
    actorReference?: string;
    actorRoles?: string[];
    changes?: AdminAuditChange[];
    correlationId?: string;
    /** Further facts about the action; the keys depend on the action. */
    details?: Record<string, unknown>;
    domainHistory?: AdminAuditDomainHistory;
    /** HTTP method. */
    method?: string;
    network?: AdminAuditNetworkDisclosure;
    operationId?: string;
    /** Route pattern. */
    path?: string;
    /** Permission the action needs. */
    permission?: string;
    resourceId?: string;
    /** Custd service that handled the request. */
    service?: string;
};
/** Audit event outcome. */
export type AdminAuditOutcome = "attempted" | "success" | "failure" | "denied" | "pending" | "viewed" | "not_recorded" | "unknown";
/** Audit list cursor. */
export type AdminAuditListCursor = {
    cursor?: string;
};
/** Audit list response. */
export type AdminAuditListResponse = {
    events: AdminAuditEvent[];
    nextCursor: AdminAuditListCursor;
    coverageBeginsAt?: string;
    retention?: AdminAuditRetentionDisclosure;
};
/** Audit network disclosure. */
export type AdminAuditNetworkDisclosure = {
    ipAddressState: AdminAuditDisclosureState;
    userAgentState: AdminAuditDisclosureState;
    ipAddress?: string;
    userAgent?: string;
};
/** Audit network disclosure ip address state. */
export type AdminAuditDisclosureState = "available" | "redacted" | "not_recorded";
/** Audit retention disclosure. */
export type AdminAuditRetentionDisclosure = {
    eventMaxAgeSeconds: number;
    ipAddressMaxAgeSeconds: number;
    userAgentMaxAgeSeconds: number;
};
/** Export format. */
export type AdminAuditExportFormat = "csv" | "json";
/** Export audit events outcome. */
export type ExportAuditEventsOutcome = "attempted" | "success" | "failure" | "denied" | "pending" | "viewed" | "not_recorded" | "unknown";
/** Tenant scope by default; global scope is system-admin only. */
export type AdminAuditScope = "tenant" | "global";
/** List audit events outcome. */
export type ListAuditEventsOutcome = "attempted" | "success" | "failure" | "denied" | "pending" | "viewed" | "not_recorded" | "unknown";
/** Reporting pack audit event. */
export type AdminReportingPackAuditEvent = {
    actorDisplayName: string;
    action: string;
    resourceType: string;
    packKey: string;
    createdAt: string;
    actorReference?: string;
};
/** Reporting pack audit list response. */
export type AdminReportingPackAuditListResponse = {
    events: AdminReportingPackAuditEvent[];
};
/** The options of `listEvents`. */
export type AdminAuditListOptions = CompanyRequestOptions & {
    /** Tenant scope by default; global scope is system-admin only. */
    scope?: AdminAuditScope;
    /** 3 to 100 characters. */
    affectedTenantSlug?: string;
    /** Optional inclusive lower bound on created_at (RFC3339). */
    since?: string;
    /** Optional exclusive upper bound on created_at (RFC3339). Must be after since. */
    until?: string;
    /** Optional actor kind filter. */
    actorKind?: string;
    /** Pseudonymous actor reference filter. */
    actorReference?: string;
    /** Optional namespaced action filter, e.g. tenant.create. */
    action?: string;
    /** Optional resource type filter. */
    resourceType?: string;
    /** Optional resource_id filter. */
    resourceId?: string;
    outcome?: ListAuditEventsOutcome;
    /** Optional request or operation correlation filter. */
    correlationId?: string;
    /** Only events of this auth environment. */
    environmentId?: string;
    /** Leave out reads: actions ending in .read, .search or .access_granted. */
    changesOnly?: boolean;
    /** Page size 1-1000. Defaults to 100 when zero. */
    limit?: number;
    /** Opaque keyset cursor returned by the prior page. */
    cursor?: string;
};
/** The options of `getEvent`. */
export type AdminAuditEventOptions = CompanyRequestOptions & {
    /** Tenant scope by default; global scope is system-admin only. */
    scope?: AdminAuditScope;
};
/** The audit log, and the audit events of reporting packs. */
export declare class AuditCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** List audit events. */
    listEvents(options?: AdminAuditListOptions): Promise<AdminAuditListResponse>;
    /**
     * Get a single audit event.
     * @param eventId Stable audit event UUID.
     */
    getEvent(eventId: string, options?: AdminAuditEventOptions): Promise<AdminAuditEvent>;
    /** List tenant-visible reporting pack audit events. */
    listReportingPackEvents(packKey: string, options?: RequestOptions): Promise<AdminReportingPackAuditListResponse>;
}
