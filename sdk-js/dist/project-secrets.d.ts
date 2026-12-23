import { type ApiRequester, type RequestOptions } from "./request.js";
/** Binding metadata. */
export type ProjectSecretBinding = {
    bindingId: string;
    secretId: string;
    companyId: string;
    projectId: string;
    environmentId: string;
    consumerService: string;
    scopeRef: string;
    createdAt: string;
};
/** Create binding request. */
export type CreateProjectSecretBindingRequest = {
    consumerService: string;
    scopeRef: string;
    companyId?: string;
};
/** Delete secret response. */
export type DeleteProjectSecretResponse = {
    deleted: boolean;
    secretId: string;
    deletedObjects: number;
};
/** List secrets response. */
export type ListProjectSecretsResponse = {
    secrets: ProjectSecretMetadata[];
};
/** Put secret request. */
export type PutProjectSecretRequest = {
    purpose: string;
    /** Secret: never log it. */
    value: string;
    companyId?: string;
    createdBySubject?: string;
};
/** Revoke binding response. */
export type RevokeProjectSecretBindingResponse = {
    revoked: boolean;
    bindingId: string;
};
/** Secret metadata. */
export type ProjectSecretMetadata = {
    secretId: string;
    name: string;
    purpose: string;
    createdAt: string;
    updatedAt: string;
    bindings: ProjectSecretBinding[];
    companyId: string;
    projectId: string;
    environmentId: string;
    byteSize?: number;
    currentVersionId?: string;
    currentVersionNumber?: number;
    keyId?: string;
};
/** The options of `listProjectSecrets`. */
export type ProjectSecretQueryOptions = RequestOptions & {
    /** Tenant company UUID when omitted from header. */
    companyId?: string;
};
/** Secrets of a project environment and what uses them. A value is never returned. */
export declare class ProjectSecretsClient {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * List redacted project secret metadata.
     * @param projectId Project UUID.
     * @param envId Environment UUID.
     */
    listProjectSecrets(projectId: string, envId: string, options?: ProjectSecretQueryOptions): Promise<ListProjectSecretsResponse>;
    /**
     * Create or rotate a write-only project secret.
     * @param projectId Project UUID.
     * @param envId Environment UUID.
     * @param name Secret name.
     */
    putProjectSecret(projectId: string, envId: string, name: string, body: PutProjectSecretRequest, options?: ProjectSecretQueryOptions): Promise<ProjectSecretMetadata>;
    /**
     * Delete a project secret and erase encrypted objects.
     * @param projectId Project UUID.
     * @param envId Environment UUID.
     * @param secretId Secret UUID.
     */
    deleteProjectSecret(projectId: string, envId: string, secretId: string, options?: ProjectSecretQueryOptions): Promise<DeleteProjectSecretResponse>;
    /**
     * Bind a consumer service and scope reference to a secret.
     * @param projectId Project UUID.
     * @param envId Environment UUID.
     * @param secretId Secret UUID.
     */
    createProjectSecretBinding(projectId: string, envId: string, secretId: string, body: CreateProjectSecretBindingRequest, options?: ProjectSecretQueryOptions): Promise<ProjectSecretBinding>;
    /**
     * Revoke a secret consumer binding.
     * @param projectId Project UUID.
     * @param envId Environment UUID.
     * @param secretId Secret UUID.
     * @param bindingId Binding UUID.
     */
    revokeProjectSecretBinding(projectId: string, envId: string, secretId: string, bindingId: string, options?: ProjectSecretQueryOptions): Promise<RevokeProjectSecretBindingResponse>;
}
