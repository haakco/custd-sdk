import { type ApiRequester, type RequestOptions } from "./request.js";
import type { AdminPrivacyRule, EventRollupDimensionProfile, PackDefinition } from "./shared-types.js";
/** Apply response. */
export type ClientSetupApplyResponse = {
    tenantSlug: string;
    manifestDigest: string;
    ready: boolean;
    state: string;
    resources: ClientSetupResourceStatus[];
    safeNextAction: string;
    safeNextActionCode: string;
    observedAt: string;
    operation?: ClientSetupOperationStatus;
};
/** Event type config desired. */
export type ClientSetupEventTypeDesiredState = {
    eventTypeSlug: string;
    rollupDimensions: EventRollupDimensionProfile;
};
/** Manifest. */
export type ClientSetupManifest = {
    eventTypeConfigs?: ClientSetupEventTypeDesiredState[];
    oauthClients?: ClientSetupOAuthClientDesiredState[];
    privacy?: ClientSetupPrivacyDesiredState;
    reportingPacks?: ClientSetupReportingPackDesiredState[];
    retention?: ClientSetupRetentionDesiredState;
    schemas?: ClientSetupSchemaDesiredState[];
};
/** O auth client desired. */
export type ClientSetupOAuthClientDesiredState = {
    clientId: string;
    purposeProfile: ClientSetupOAuthPurposeProfile;
    environment?: string;
    name?: string;
};
/** O auth client desired purpose profile. */
export type ClientSetupOAuthPurposeProfile = "ingest" | "schema" | "reporting" | "lifecycle" | "broker" | "workflow_timing";
/** Operation pending status. */
export type ClientSetupOperationPending = {
    nextAttemptAt: string;
    lastFailure?: AuthProjectOperationRetryFailure;
};
/** Operation retry failure. */
export type AuthProjectOperationRetryFailure = {
    code: string;
    observedAt: string;
    resources: ClientSetupResourceStatus[];
};
/** Operation status. */
export type ClientSetupOperationStatus = {
    uuid: string;
    idempotencyKey: string;
    state: ClientSetupOperationStatusState;
    attemptCount: number;
    createdAt: string;
    updatedAt: string;
    completedAt?: string;
    errorCode?: string;
    leaseExpiresAt?: string;
    pending?: ClientSetupOperationPending;
};
/** Operation status state. */
export type ClientSetupOperationStatusState = "pending" | "success" | "failure" | "unknown";
/** Privacy desired. */
export type ClientSetupPrivacyDesiredState = {
    enabled: boolean;
    applyMode?: string;
    rules?: AdminPrivacyRule[];
};
/** Readiness response. */
export type ClientSetupReadinessResponse = {
    tenantSlug: string;
    manifestDigest: string;
    ready: boolean;
    state: string;
    resources: ClientSetupResourceStatus[];
    safeNextAction: string;
    safeNextActionCode: string;
    observedAt: string;
    operation?: ClientSetupOperationStatus;
};
/** Reporting pack desired. */
export type ClientSetupReportingPackDesiredState = {
    definition: PackDefinition;
    expectedRevision?: number;
};
/** Resource status. */
export type ClientSetupResourceStatus = {
    kind: string;
    key: string;
    state: string;
    ready: boolean;
    safeNextAction: string;
    safeNextActionCode: string;
    detail?: string;
};
/** Retention desired. */
export type ClientSetupRetentionDesiredState = {
    maxAgeDays: number;
    classes: string[];
};
/** Schema desired. */
export type ClientSetupSchemaDesiredState = {
    eventTypeSlug: string;
    version: string;
    /** The JSON Schema document itself, not a string holding it. */
    schemaJson: unknown;
    enabled: boolean;
    dialect?: string;
};
/** Applies a declared company setup and reports whether it is ready. */
export declare class ClientSetupCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /**
     * Apply tenant desired state.
     * @param tenantSlug Tenant slug from the authenticated tenant context.
     */
    apply(tenantSlug: string, body: ClientSetupManifest, options?: RequestOptions): Promise<ClientSetupApplyResponse>;
    /**
     * Read tenant desired-state readiness.
     * @param tenantSlug Tenant slug from the authenticated tenant context.
     */
    readiness(tenantSlug: string, options?: RequestOptions): Promise<ClientSetupReadinessResponse>;
}
