import { type ApiRequester, type RequestOptions } from "./request.js";
/** Storage alert delivery. */
export type AdminStorageAlertDelivery = {
    state: string;
    error?: string;
    updatedAt?: string;
};
/** Storage alert evaluation. */
export type AdminStorageAlertEvaluation = {
    breached: boolean;
    measuredValue: number;
    evaluatedAt: string;
    firedAt?: string;
};
/** Storage alert event. */
export type AdminStorageAlertEvent = {
    eventId: string;
    tenantSlug: string;
    metric: string;
    channel: AdminStorageAlertEventChannel;
    measurement: AdminStorageAlertMeasurement;
    delivery: AdminStorageAlertDelivery;
    triggeredAt: string;
    emailRecipient?: string;
    ruleId?: string;
};
/** Storage alert event channel. */
export type AdminStorageAlertEventChannel = "email" | "webhook" | "slack";
/** Storage alert event list response. */
export type AdminStorageAlertEventListResponse = {
    events: AdminStorageAlertEvent[];
};
/** Storage alert measurement. */
export type AdminStorageAlertMeasurement = {
    measuredValue: number;
    limitBytes: number;
    thresholdPercent: number;
    warningState: string;
};
/** Storage alert rule. */
export type AdminStorageAlertRule = {
    ruleId: string;
    tenantSlug: string;
    metric: string;
    thresholdPercent: number;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
    evaluation?: AdminStorageAlertEvaluation;
};
/** Storage alert rule create request. */
export type AdminStorageAlertRuleCreateRequest = {
    metric: string;
    thresholdPercent: number;
    /** Omitted means false. */
    enabled?: boolean;
};
/** Storage alert rule list response. */
export type AdminStorageAlertRuleListResponse = {
    rules: AdminStorageAlertRule[];
};
/** Alerts on stored data. */
export declare class AdminStorageAlertsNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Create a tenant storage alert rule.
     * @param tenantSlug Tenant slug.
     */
    createRule(tenantSlug: string, body: AdminStorageAlertRuleCreateRequest, options?: RequestOptions): Promise<AdminStorageAlertRule>;
    /**
     * List a tenant's storage alert rules.
     * @param tenantSlug Tenant slug.
     */
    listRules(tenantSlug: string, options?: RequestOptions): Promise<AdminStorageAlertRuleListResponse>;
    /**
     * List recent storage alert events for a tenant.
     * @param tenantSlug Tenant slug.
     */
    listEvents(tenantSlug: string, options?: RequestOptions): Promise<AdminStorageAlertEventListResponse>;
    /**
     * Delete a tenant storage alert rule.
     * @param tenantSlug Tenant slug.
     * @param ruleId Alert rule UUID.
     */
    deleteRule(tenantSlug: string, ruleId: string, options?: RequestOptions): Promise<void>;
}
