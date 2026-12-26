import { type ApiRequester, type CompanyRequestOptions } from "./request.js";
/** Data scope. */
export type DataScope = {
    uuid: string;
    code: string;
    name: string;
    status: DataScopeStatus;
    createdAt: string;
    updatedAt: string;
};
/** Data scope create request. */
export type DataScopeCreateRequest = {
    /** 1 to 128 characters. */
    code: string;
    /** 1 to 100 characters. */
    name: string;
};
/** Data scope grant request. */
export type DataScopeGrant = {
    principal: DataScopePrincipalRef;
    target: DataScopeGrantTarget;
    action: DataScopeAction;
};
/** Data scope grant request action. */
export type DataScopeAction = "read" | "write";
/** Data scope list response. */
export type DataScopeListResponse = {
    scopes: DataScope[];
};
/** Data scope resource. */
export type DataScopeResource = {
    uuid: string;
    scopeUuid: string;
    code: string;
    name: string;
    status: DataScopeStatus;
    createdAt: string;
    updatedAt: string;
};
/** Data scope resource create request. */
export type DataScopeResourceCreateRequest = {
    /** 1 to 128 characters. */
    code: string;
    /** 1 to 100 characters. */
    name: string;
};
/** Data scope resource list response. */
export type DataScopeResourceListResponse = {
    resources: DataScopeResource[];
};
/** Data scope resource status. */
export type DataScopeStatus = "active" | "disabled";
/** Data scope resource update request. */
export type DataScopeResourceUpdateRequest = {
    /** At most 100 characters. */
    name?: string;
    status?: DataScopeStatus;
};
/** Data scope update request. */
export type DataScopeUpdateRequest = {
    /** At most 100 characters. */
    name?: string;
    status?: DataScopeStatus;
};
/** Grant list response. */
export type DataScopeGrantListResponse = {
    grants: DataScopeGrant[];
};
/** Grant target. */
export type DataScopeGrantTarget = {
    kind: DataScopeGrantTargetKind;
    resourceUuid?: string;
    scopeUuid?: string;
};
/** Grant target kind. */
export type DataScopeGrantTargetKind = "parent" | "sub_client" | "resource";
/** Principal kind: human or machine. */
export type DataScopePrincipalKind = "human" | "machine";
/** Principal ref. */
export type DataScopePrincipalRef = {
    kind: DataScopePrincipalKind;
    clientId?: string;
    userUuid?: string;
};
/** What `listGrants` asks for. */
export type DataScopeGrantQuery = {
    /** Principal kind: human or machine. */
    kind?: DataScopePrincipalKind;
    /** Human principal's stable user UUID. */
    userUuid?: string;
    /** Machine principal's OAuth client ID. */
    clientId?: string;
};
/** Data scopes, their resources and grants. */
export declare class DataScopeAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create a data scope. */
    createScope(body: DataScopeCreateRequest, options?: CompanyRequestOptions): Promise<DataScope>;
    /**
     * List data scopes.
     * @param includeDisabled Include disabled scopes in the bounded catalogue.
     */
    listScopes(includeDisabled?: boolean, options?: CompanyRequestOptions): Promise<DataScopeListResponse>;
    /** Get a data scope. */
    getScope(scopeUuid: string, options?: CompanyRequestOptions): Promise<DataScope>;
    /** Update a data scope. */
    updateScope(scopeUuid: string, body: DataScopeUpdateRequest, options?: CompanyRequestOptions): Promise<DataScope>;
    /** Disable a data scope. */
    disableScope(scopeUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /** Create a data-scope resource. */
    createResource(scopeUuid: string, body: DataScopeResourceCreateRequest, options?: CompanyRequestOptions): Promise<DataScopeResource>;
    /**
     * List data-scope resources.
     * @param includeDisabled Include disabled resources in the bounded catalogue.
     */
    listResources(scopeUuid: string, includeDisabled?: boolean, options?: CompanyRequestOptions): Promise<DataScopeResourceListResponse>;
    /** Get a data-scope resource. */
    getResource(scopeUuid: string, resourceUuid: string, options?: CompanyRequestOptions): Promise<DataScopeResource>;
    /** Update a data-scope resource. */
    updateResource(scopeUuid: string, resourceUuid: string, body: DataScopeResourceUpdateRequest, options?: CompanyRequestOptions): Promise<DataScopeResource>;
    /** Disable a data-scope resource. */
    disableResource(scopeUuid: string, resourceUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /** Create a data-scope grant. */
    createGrant(body: DataScopeGrant, options?: CompanyRequestOptions): Promise<DataScopeGrant>;
    /** List data-scope grants. */
    listGrants(query?: DataScopeGrantQuery, options?: CompanyRequestOptions): Promise<DataScopeGrantListResponse>;
    /** Revoke a data-scope grant. */
    revokeGrant(body: DataScopeGrant, options?: CompanyRequestOptions): Promise<void>;
}
