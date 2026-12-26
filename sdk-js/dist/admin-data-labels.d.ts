import { type ApiRequester, type CompanyRequestOptions } from "./request.js";
/** Data label assignment list response. */
export type DataLabelAssignmentListResponse = {
    eventTypeDefaults: EventTypeDataLabelDefault[];
    schemaFieldAssignments: SchemaFieldDataLabelAssignment[];
};
/** Data label catalogue assignment. */
export type DataLabelCatalogueAssignment = {
    scope: string;
    definitionUuid: string;
    valueUuid: string;
    eventTypeSlug?: string;
    fieldPath?: string;
    schemaUuid?: string;
};
/** Data label catalogue dataset. */
export type DataLabelCatalogueDataset = {
    displayName: string;
    definitionUuid?: string;
    unit?: string;
    valueUuids?: string[];
};
/** Data label catalogue pack. */
export type DataLabelCataloguePack = {
    displayName: string;
    enabled: boolean;
    datasets: DataLabelCatalogueDataset[];
};
/** Data label catalogue response. */
export type DataLabelCatalogueResponse = {
    catalogue: DataLabelCatalogue;
    assignments: DataLabelCatalogueAssignment[];
    reportingPacks: DataLabelCataloguePack[];
    fingerprint: string;
};
/** Data label definition. */
export type DataLabelDefinition = {
    uuid: string;
    authority: string;
    key: string;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
    values: DataLabelValue[];
    displayName: string;
    description: string;
    allowedScopes: string[];
    sensitivity: DataLabelSensitivity;
    intendedUse: string;
    synonyms: string[];
    propagationPolicy: DataLabelPropagationPolicy;
};
/** Data label definition create request. */
export type DataLabelDefinitionCreateRequest = {
    /** 3 to 64 characters. */
    key: string;
    /** 1 to 100 characters. */
    displayName: string;
    /** 1 to 6 items. No repeated items. */
    allowedScopes: string[];
    sensitivity: DataLabelSensitivity;
    propagationPolicy: DataLabelPropagationPolicy;
    /** At most 512 characters. */
    description?: string;
    /** At most 512 characters. */
    intendedUse?: string;
    /** At most 16 items. No repeated items. */
    synonyms?: string[];
};
/** Data label definition create request propagation policy. */
export type DataLabelPropagationPolicy = "none" | "event_type_to_event" | "pack_selected";
/** Data label definition create request sensitivity. */
export type DataLabelSensitivity = "public" | "internal" | "personal" | "restricted";
/** Data label definition list response. */
export type DataLabelDefinitionListResponse = {
    definitions: DataLabelDefinition[];
};
/** Data label definition update request. */
export type DataLabelDefinitionUpdateRequest = {
    /** 1 to 100 characters. */
    displayName: string;
    /** 1 to 6 items. No repeated items. */
    allowedScopes: string[];
    sensitivity: DataLabelSensitivity;
    propagationPolicy: DataLabelPropagationPolicy;
    /** At most 512 characters. */
    description?: string;
    /** At most 512 characters. */
    intendedUse?: string;
    /** At most 16 items. No repeated items. */
    synonyms?: string[];
};
/** Data label usage. */
export type DataLabelUsage = {
    definitionUuid: string;
    valueUuid: string;
    eventTypeDefaults: number;
    schemaFieldAssignments: number;
    total: number;
};
/** Data label usage list response. */
export type DataLabelUsageListResponse = {
    usage: DataLabelUsage[];
};
/** Data label value. */
export type DataLabelValue = {
    uuid: string;
    value: string;
    displayName: string;
    description: string;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
};
/** Data label value create request. */
export type DataLabelValueCreateRequest = {
    /** 1 to 128 characters. */
    value: string;
    /** 1 to 100 characters. */
    displayName: string;
    /** At most 512 characters. */
    description?: string;
};
/** Data label value update request. */
export type DataLabelValueUpdateRequest = {
    /** 1 to 100 characters. */
    displayName: string;
    /** At most 512 characters. */
    description?: string;
};
/** Descriptive label. */
export type DescriptiveDataLabel = {
    definitionUuid: string;
    key: string;
    displayName: string;
    enabled: boolean;
    description?: string;
    intendedUse?: string;
    sensitivity?: DataLabelSensitivity;
    synonyms?: string[];
};
/** Descriptive label catalogue. */
export type DataLabelCatalogue = {
    labels: DescriptiveDataLabel[];
};
/** Event type data label default. */
export type EventTypeDataLabelDefault = {
    eventTypeSlug: string;
    definitionUuid: string;
    valueUuid: string;
};
/** Event type data label default request. */
export type EventTypeDataLabelDefaultRequest = {
    valueUuid: string;
};
/** Schema field data label assignment. */
export type SchemaFieldDataLabelAssignment = {
    assignmentUuid: string;
    schemaUuid: string;
    fieldPath: string;
    definitionUuid: string;
    valueUuid: string;
};
/** Schema field data label assignment request. */
export type SchemaFieldDataLabelAssignmentRequest = {
    /** 2 to 256 characters. */
    fieldPath: string;
    definitionUuid: string;
    valueUuid: string;
};
/** Data labels, their values and where they apply. */
export declare class DataLabelAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create data label. */
    create(body: DataLabelDefinitionCreateRequest, options?: CompanyRequestOptions): Promise<DataLabelDefinition>;
    /**
     * List data labels.
     * @param includeDisabled Include disabled definitions and values within the bounded tenant catalogue.
     */
    list(includeDisabled?: boolean, options?: CompanyRequestOptions): Promise<DataLabelDefinitionListResponse>;
    /**
     * Get data-label catalogue.
     * @param includeDisabled Include disabled definitions and values within the bounded tenant catalogue.
     */
    catalogue(includeDisabled?: boolean, options?: CompanyRequestOptions): Promise<DataLabelCatalogueResponse>;
    /** List data-label usage. */
    listUsage(options?: CompanyRequestOptions): Promise<DataLabelUsageListResponse>;
    /** Get data label. */
    get(definitionUuid: string, includeDisabled?: boolean, options?: CompanyRequestOptions): Promise<DataLabelDefinition>;
    /** Update data label metadata. */
    update(definitionUuid: string, body: DataLabelDefinitionUpdateRequest, options?: CompanyRequestOptions): Promise<DataLabelDefinition>;
    /** Disable data label. */
    disable(definitionUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /** Create data-label value. */
    createValue(definitionUuid: string, body: DataLabelValueCreateRequest, options?: CompanyRequestOptions): Promise<DataLabelValue>;
    /** Update data-label value. */
    updateValue(valueUuid: string, body: DataLabelValueUpdateRequest, options?: CompanyRequestOptions): Promise<DataLabelValue>;
    /** Disable data-label value. */
    disableValue(valueUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /** List data-label assignments. */
    listAssignments(options?: CompanyRequestOptions): Promise<DataLabelAssignmentListResponse>;
    /** Remove schema-field data label. */
    removeSchemaFieldAssignment(assignmentUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /** Set schema-field data label. */
    setSchemaFieldAssignment(schemaUuid: string, body: SchemaFieldDataLabelAssignmentRequest, options?: CompanyRequestOptions): Promise<void>;
    /** Set event-type data-label default. */
    setEventTypeDefault(slug: string, definitionUuid: string, body: EventTypeDataLabelDefaultRequest, options?: CompanyRequestOptions): Promise<void>;
    /** Remove event-type data-label default. */
    removeEventTypeDefault(slug: string, definitionUuid: string, options?: CompanyRequestOptions): Promise<void>;
}
