import { type ApiRequester, type RequestOptions } from "./request.js";
import type { Dashboard, DashboardPanelDisplayConfig, DashboardPanelQueryConfig, DashboardPanelQueryRequest, DashboardPanelQueryResult, DashboardVariable } from "./shared-types.js";
/** Clone dashboard request. */
export type CloneDashboardRequest = {
    folder?: string;
    slug?: string;
    title?: string;
    visibility?: DashboardVisibility;
};
/** Clone dashboard request visibility. */
export type DashboardVisibility = "private" | "company";
/** Create dashboard request. */
export type CreateDashboardRequest = {
    title: string;
    defaultRange?: string;
    description?: string;
    folder?: string;
    panels?: DashboardPanelInput[];
    refreshSeconds?: number;
    slug?: string;
    tags?: string[];
    variables?: DashboardVariable[];
    visibility?: DashboardVisibility;
};
/** Create share request. */
export type CreateDashboardShareRequest = {
    label: string;
    allowRangeChange?: boolean;
    expiresAt?: string;
    lockedRange?: string;
    lockedVariables?: Record<string, string>;
};
/** Created share response. */
export type CreatedDashboardShare = {
    share: DashboardShare;
    /** One-time plaintext share token; embed in the URL fragment (#token). Secret: never log it. */
    token: string;
};
/** Dashboard list response. */
export type DashboardList = {
    dashboards: Dashboard[];
};
/** Panel input. */
export type DashboardPanelInput = {
    title: string;
    panelKind: DashboardPanelKind;
    queryConfig: DashboardPanelQueryConfig;
    displayConfig: DashboardPanelDisplayConfig;
    colSpan?: number;
    description?: string;
    positionOrder?: number;
    querySource?: DashboardQuerySource;
    rowSpan?: number;
    sectionTitle?: string;
    uuid?: string;
};
/** Panel input panel kind. */
export type DashboardPanelKind = "timeseries" | "stat" | "table" | "ranked_bar" | "logs" | "traces" | "text";
/** Panel input query source. */
export type DashboardQuerySource = "metric" | "logs" | "log_rate" | "traces" | "route_health";
/** Query preview request. */
export type DashboardQueryPreviewRequest = {
    panelKind: DashboardPanelKind;
    queryConfig: DashboardPanelQueryConfig;
    from?: string;
    querySource?: DashboardQuerySource;
    range?: string;
    to?: string;
    variables?: Record<string, string>;
};
/** Share list response. */
export type DashboardShareList = {
    shares: DashboardShare[];
};
/** Share response. */
export type DashboardShare = {
    uuid: string;
    dashboardUuid: string;
    label: string;
    tokenPrefix: string;
    lockedVariables: Record<string, string>;
    allowRangeChange: boolean;
    createdAt: string;
    createdBy?: string;
    expiresAt?: string;
    lastAccessedAt?: string;
    lockedRange?: string;
    revokedAt?: string;
};
/** Update dashboard request. */
export type UpdateDashboardRequest = {
    /** Current dashboard version for optimistic concurrency control. */
    version: number;
    defaultRange?: string;
    description?: string;
    folder?: string;
    panels?: DashboardPanelInput[];
    refreshSeconds?: number;
    slug?: string;
    tags?: string[];
    title?: string;
    variables?: DashboardVariable[];
    visibility?: DashboardVisibility;
};
/** What `listDashboards` asks for. */
export type ListDashboardsQuery = {
    /** Filter dashboards by exact folder name. */
    folder?: string;
    /** Filter dashboards containing this tag. */
    tag?: string;
    /** Case-insensitive substring match against title, slug, or description. */
    search?: string;
    /** Include built-in operational dashboards. Default True. */
    includeBuiltins?: boolean;
};
/** Saved and built-in operational dashboards, panel queries and read-only share links. A share token is
 * returned only when it is created: store it and never log it. */
export declare class DashboardsClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create a saved dashboard with variables and ordered panels. */
    createDashboard(body: CreateDashboardRequest, options?: RequestOptions): Promise<Dashboard>;
    /** List saved and built-in operational dashboards. */
    listDashboards(query?: ListDashboardsQuery, options?: RequestOptions): Promise<DashboardList>;
    /** Dry-run an unsaved dashboard panel query. */
    previewDashboardQuery(body: DashboardQueryPreviewRequest, options?: RequestOptions): Promise<DashboardPanelQueryResult>;
    /** Get one saved or built-in dashboard with ordered panels. */
    getDashboard(uuid: string, options?: RequestOptions): Promise<Dashboard>;
    /** Atomically update a saved dashboard using optimistic version locking. */
    updateDashboard(uuid: string, body: UpdateDashboardRequest, options?: RequestOptions): Promise<Dashboard>;
    /** Soft-delete a saved dashboard and revoke its shares. */
    deleteDashboard(uuid: string, options?: RequestOptions): Promise<void>;
    /** Clone a saved or built-in dashboard into an editable company copy. */
    cloneDashboard(uuid: string, body: CloneDashboardRequest, options?: RequestOptions): Promise<Dashboard>;
    /** Execute one dashboard panel query against analytics-api. */
    queryDashboardPanel(uuid: string, panelUuid: string, body: DashboardPanelQueryRequest, options?: RequestOptions): Promise<DashboardPanelQueryResult>;
    /** Mint a fragment-token read-only dashboard share link. */
    createDashboardShare(uuid: string, body: CreateDashboardShareRequest, options?: RequestOptions): Promise<CreatedDashboardShare>;
    /** List read-only share links for a dashboard. */
    listDashboardShares(uuid: string, options?: RequestOptions): Promise<DashboardShareList>;
    /** Revoke a dashboard share link. */
    revokeDashboardShare(uuid: string, shareUuid: string, options?: RequestOptions): Promise<void>;
}
