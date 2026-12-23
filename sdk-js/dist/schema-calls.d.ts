import { type ApiRequester, type RequestOptions } from "./request.js";
/** Dry run schema request. */
export type SchemaDryRunRequest = {
    /** The JSON Schema document, encoded as a string. */
    jsonSchema: string;
    slug: string;
    name: string;
    version: string;
    /** Payloads to check against the schema. */
    examples?: unknown[];
};
/** Event schema response. */
export type EventSchemaVersion = {
    version: string;
    jsonSchema: string;
    isActive: boolean;
    enabled: boolean;
};
/** Event type response. */
export type RegisteredEventType = {
    slug: string;
    name: string;
    enabled: boolean;
};
/** Example validation response. */
export type SchemaExampleResult = {
    index: number;
    valid: boolean;
    issueCodes: string[];
    issues: SchemaValidationIssue[];
};
/** Infer schema request. */
export type SchemaInferenceRequest = {
    /** Payloads to infer the schema from. At least 1 item. */
    samples: unknown[];
};
/** Register schema request. */
export type EventSchemaRegisterRequest = {
    slug: string;
    name: string;
    version: string;
    /** The JSON Schema document, encoded as a string. */
    jsonSchema: string;
    /** Omitted means false. */
    enabled?: boolean;
    /** Omitted means false. */
    isActive?: boolean;
};
/** Schema conflict response. */
export type SchemaConflictResponse = {
    field: string;
    message: string;
};
/** Schema inference response. */
export type SchemaInferenceResponse = {
    valid: boolean;
    issues: SchemaValidationIssue[];
    inferenceWarnings: SchemaValidationIssue[];
    candidateSchema: string;
    validatorEngine: string;
    validatorVersion: string;
    schemaChecksum: string;
    schemaDialect: string;
};
/** Schema state response. */
export type EventSchemaStateResult = {
    updated: boolean;
};
/** Schema validation response. */
export type SchemaValidationResponse = {
    valid: boolean;
    schemaValid: boolean;
    issues: SchemaValidationIssue[];
    warnings: SchemaValidationIssue[];
    exampleResults: SchemaExampleResult[];
    normalizedSchema: string;
    dialect: string;
    checksum: string;
    wouldCreateEventType: boolean;
    wouldCreateVersion: boolean;
    conflicts: SchemaConflictResponse[];
    validatorEngine: string;
    validatorVersion: string;
    schemaChecksum: string;
    schemaDialect: string;
};
/** Service validation issue response. */
export type SchemaValidationIssue = {
    path: string;
    keyword: string;
    message: string;
    schemaLocation: string;
    instanceLocation: string;
    severity: string;
};
/** Validate schema request. */
export type SchemaValidationRequest = {
    /** The JSON Schema document, encoded as a string. */
    jsonSchema: string;
    /** Payloads to check against the schema. */
    examples?: unknown[];
    name?: string;
    slug?: string;
    version?: string;
};
/** What `list` returns. */
export type RegisteredEventTypeList = {
    eventTypes: RegisteredEventType[];
};
/** What `listVersions` returns. */
export type EventSchemaVersionList = {
    versions: EventSchemaVersion[];
};
/** What `get` returns. */
export type EventSchemaDocument = {
    schema: Record<string, unknown>;
};
/** Event schemas. */
export declare class SchemaCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Register an event schema version. */
    register(body: EventSchemaRegisterRequest, options?: RequestOptions): Promise<RegisteredEventType>;
    /** List event types that have schemas. */
    list(options?: RequestOptions): Promise<RegisteredEventTypeList>;
    /** Report what registering a schema would change. */
    dryRun(body: SchemaDryRunRequest, options?: RequestOptions): Promise<SchemaValidationResponse>;
    /** Infer a schema from sample payloads. */
    infer(body: SchemaInferenceRequest, options?: RequestOptions): Promise<SchemaInferenceResponse>;
    /** Validate a schema and example payloads. */
    validate(body: SchemaValidationRequest, options?: RequestOptions): Promise<SchemaValidationResponse>;
    /**
     * Disable an event type.
     * @param eventType Event type slug.
     */
    disableEventType(eventType: string, options?: RequestOptions): Promise<EventSchemaStateResult>;
    /**
     * List the schema versions of an event type.
     * @param eventType Event type slug.
     */
    listVersions(eventType: string, options?: RequestOptions): Promise<EventSchemaVersionList>;
    /**
     * Get one schema version as its JSON Schema document.
     * @param eventType Event type slug.
     * @param version Schema version.
     */
    get(eventType: string, version: string, options?: RequestOptions): Promise<EventSchemaDocument>;
    /**
     * Make a schema version the active one.
     * @param eventType Event type slug.
     * @param version Schema version.
     */
    activate(eventType: string, version: string, options?: RequestOptions): Promise<EventSchemaStateResult>;
    /**
     * Enable a schema version.
     * @param eventType Event type slug.
     * @param version Schema version.
     */
    enable(eventType: string, version: string, options?: RequestOptions): Promise<EventSchemaStateResult>;
    /**
     * Disable a schema version.
     * @param eventType Event type slug.
     * @param version Schema version.
     */
    disable(eventType: string, version: string, options?: RequestOptions): Promise<EventSchemaStateResult>;
}
