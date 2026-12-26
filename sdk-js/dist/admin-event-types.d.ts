import { type ApiRequester, type RequestOptions } from "./request.js";
import type { EventRollupDimensionProfile } from "./shared-types.js";
/** Event category config. */
export type EventCategoryConfig = {
    slug: string;
    name: string;
    retentionDays: number | null;
    isAudit: boolean;
    /** Rollup slot to its ordered scope:key lookups. */
    rollupDimensions?: Record<string, string[]>;
};
/** Event category config list response. */
export type EventCategoryConfigListResponse = {
    eventCategories: EventCategoryConfig[];
};
/** Event category config update request. */
export type EventCategoryConfigUpdateRequest = {
    /** Omitted means false. */
    isAudit?: boolean;
    /** Retention override in days; omit to clear it. */
    retentionDays?: number | null;
    rollupDimensions?: EventRollupDimensionProfile;
};
/** Event type config. */
export type EventTypeConfig = {
    slug: string;
    name: string;
    categorySlug: string;
    retentionDays: number | null;
    categoryRetentionDays: number | null;
    categoryIsAudit: boolean;
    /** Rollup slot to its ordered scope:key lookups. */
    rollupDimensions?: Record<string, string[]>;
};
/** Event type config list response. */
export type EventTypeConfigListResponse = {
    eventTypes: EventTypeConfig[];
};
/** Event type config update request. */
export type EventTypeConfigUpdateRequest = {
    /** Retention override in days; omit to clear it. */
    retentionDays?: number | null;
    rollupDimensions?: EventRollupDimensionProfile;
};
/** Event types and categories. */
export declare class EventTypeAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List event types. */
    list(companySlug?: string, options?: RequestOptions): Promise<EventTypeConfigListResponse>;
    /**
     * Update event type.
     * @param slug Event type slug.
     */
    update(slug: string, body: EventTypeConfigUpdateRequest, companySlug?: string, options?: RequestOptions): Promise<void>;
    /** List event categories. */
    listCategories(options?: RequestOptions): Promise<EventCategoryConfigListResponse>;
    /**
     * Update event category.
     * @param slug Event category slug.
     */
    updateCategory(slug: string, body: EventCategoryConfigUpdateRequest, options?: RequestOptions): Promise<void>;
}
