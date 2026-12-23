import { type ApiRequester, type RequestOptions } from "./request.js";
/** Schema action dry run request. */
export type AdminSchemaDryRunRequest = {
    tenantSlug: string;
    eventTypeSlug: string;
    schemaJson: string;
    dialect: string;
    /** Events to check against the schema, each any JSON value. */
    samples?: unknown[];
};
/** Schema action dry run result. */
export type AdminSchemaDryRunResult = {
    passed: number;
    failed: number;
    issues: AdminSchemaIssue[];
};
/** Schema action enable request. */
export type AdminSchemaEnableRequest = {
    tenantSlug: string;
    eventTypeSlug: string;
    version: string;
    enabledAt?: string;
};
/** Schema action register request. */
export type AdminSchemaRegisterRequest = {
    tenantSlug: string;
    eventTypeSlug: string;
    version: string;
    schemaJson: string;
    dialect: string;
    checksum: string;
    /** Omitted means false. */
    enabled?: boolean;
};
/** Schema action validate request. */
export type AdminSchemaValidateRequest = {
    tenantSlug: string;
    eventTypeSlug: string;
    schemaJson: string;
    dialect: string;
};
/** Schema action validate result. */
export type AdminSchemaValidateResult = {
    valid: boolean;
    issues: AdminSchemaIssue[];
    suggestedAction: string;
};
/** Schema audit response. */
export type AdminSchemaAuditListResponse = {
    schemas: AdminSchemaAuditResult[];
    summary: AdminSchemaAuditSummary;
};
/** Schema audit result. */
export type AdminSchemaAuditResult = {
    tenantSlug: string;
    eventTypeSlug: string;
    version: string;
    schemaChecksum: string;
    dialect: string;
    legacyCompile: AdminSchemaCompileResult;
    sharedCompile: AdminSchemaCompileResult;
    exampleValidation: AdminSchemaExampleValidation;
    class: string;
    issueCodes: string[];
    recommendedAction: string;
};
/** Schema audit summary. */
export type AdminSchemaAuditSummary = {
    total: number;
    compatible: number;
    needsMigration: number;
    blocked: number;
};
/** Schema compile result. */
export type AdminSchemaCompileResult = {
    valid: boolean;
    issues: string[];
};
/** Schema example validation summary. */
export type AdminSchemaExampleValidation = {
    discovered: number;
    run: number;
    sameAccept: number;
    sameReject: number;
    deltas: number;
    issueCodes: string[];
};
/** Schema issue. */
export type AdminSchemaIssue = {
    path: string;
    code: string;
    message: string;
};
/** Checks, registers and enables event schemas for a company. */
export declare class AdminSchemaNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Audit active tenant schemas.
     * @param tenantSlug 3 to 100 characters.
     */
    audit(tenantSlug: string, options?: RequestOptions): Promise<AdminSchemaAuditListResponse>;
    /** Validate a candidate schema. */
    validate(body: AdminSchemaValidateRequest, options?: RequestOptions): Promise<AdminSchemaValidateResult>;
    /**
     * Dry-run a candidate schema against sample events.
     * @param tenantSlug 3 to 100 characters.
     * @param eventType 1 to 100 characters.
     */
    dryRun(tenantSlug: string, eventType: string, body: AdminSchemaDryRunRequest, options?: RequestOptions): Promise<AdminSchemaDryRunResult>;
    /**
     * Enable a registered schema version.
     * @param tenantSlug 3 to 100 characters.
     * @param eventType 1 to 100 characters.
     */
    enableVersion(tenantSlug: string, eventType: string, body: AdminSchemaEnableRequest, options?: RequestOptions): Promise<void>;
    /**
     * Register a schema version.
     * @param tenantSlug 3 to 100 characters.
     * @param eventType 1 to 100 characters.
     */
    register(tenantSlug: string, eventType: string, body: AdminSchemaRegisterRequest, options?: RequestOptions): Promise<void>;
}
