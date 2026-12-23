import { type ApiRequester, type RequestOptions } from "./request.js";
/** O auth client. */
export type AdminOAuthClient = {
    clientId: string;
    companySlug: string;
    scopes: string[];
    profile: string;
    createdAt?: string;
    displayName?: string;
    environment?: string;
    permissions?: string[];
    purposeProfile?: string;
    roles?: string[];
};
/** O auth client create request. */
export type AdminOAuthClientCreate = {
    clientId: string;
    companySlug: string;
    displayName?: string;
    environment?: string;
    permissions?: string[];
    /** Machine profile for explicit scopes; omit with roles or purposeProfile. */
    profile?: string;
    purposeProfile?: string;
    roles?: string[];
    /** Required unless roles or purposeProfile is given. */
    scopes?: string[];
    siteUuid?: string;
};
/** O auth client create response. */
export type AdminOAuthClientCreateResponse = {
    clientId: string;
    companySlug: string;
    scopes: string[];
    profile: string;
    /** Secret: never log it. */
    clientSecret?: string;
    displayName?: string;
    loginSetup?: AdminOAuthClientLoginSetup;
    permissions?: string[];
    purposeProfile?: string;
    roles?: string[];
};
/** O auth client list response. */
export type AdminOAuthClientListResponse = {
    clients: AdminOAuthClient[];
};
/** O auth client login setup. */
export type AdminOAuthClientLoginSetup = {
    clientId: string;
    profileName: string;
    apiUrl: string;
    issuerUrl: string;
    audience: string;
    scopes: string[];
    redirectUris: string[];
    configInitCommand: string;
};
/** O auth client roles request. */
export type AdminOAuthClientRolesRequest = {
    roles: string[];
    capabilities?: string[];
    permissions?: string[];
};
/** O auth client secret response. */
export type AdminOAuthClientSecretResponse = {
    /** Secret: never log it. */
    clientSecret: string;
};
/** O auth client update scopes request. */
export type AdminOAuthClientUpdateScopesRequest = {
    /** At least 1 item. */
    scopes: string[];
};
/** OAuth clients. A client secret is returned only on create and rotate: store it and never log it. */
export declare class AdminOAuthClientNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create an OAuth client. */
    create(body: AdminOAuthClientCreate, options?: RequestOptions): Promise<AdminOAuthClientCreateResponse>;
    /** List visible OAuth clients. */
    list(options?: RequestOptions): Promise<AdminOAuthClientListResponse>;
    /**
     * Get an OAuth client.
     * @param clientId OAuth client identifier.
     */
    get(clientId: string, options?: RequestOptions): Promise<AdminOAuthClient>;
    /**
     * Delete an OAuth client.
     * @param clientId OAuth client identifier.
     */
    delete(clientId: string, options?: RequestOptions): Promise<void>;
    /**
     * Replace an OAuth client secret after unknown delivery.
     * @param clientId OAuth client identifier.
     */
    replaceUnknownSecret(clientId: string, options?: RequestOptions): Promise<AdminOAuthClientSecretResponse>;
    /**
     * Set a machine credential's roles.
     * @param clientId OAuth client identifier.
     */
    setRoles(clientId: string, body: AdminOAuthClientRolesRequest, options?: RequestOptions): Promise<AdminOAuthClient>;
    /**
     * Rotate an OAuth client secret.
     * @param clientId OAuth client identifier.
     */
    rotateSecret(clientId: string, options?: RequestOptions): Promise<AdminOAuthClientSecretResponse>;
    /**
     * Update OAuth client scopes.
     * @param clientId OAuth client identifier.
     */
    updateScopes(clientId: string, body: AdminOAuthClientUpdateScopesRequest, options?: RequestOptions): Promise<AdminOAuthClient>;
}
