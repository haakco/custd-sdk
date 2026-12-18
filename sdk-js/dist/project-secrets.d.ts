import type { RequestOptions } from "./index.js";
type ProjectSecretsRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
export type ProjectSecretQueryOptions = RequestOptions & {
    companyId?: string;
};
/** Write-only secret payload. Responses never include `value`. */
export type PutProjectSecretRequest = {
    purpose: string;
    value: string;
    companyId?: string;
    createdBySubject?: string;
};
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
export type ProjectSecretMetadata = {
    secretId: string;
    companyId: string;
    projectId: string;
    environmentId: string;
    name: string;
    purpose: string;
    currentVersionId?: string;
    currentVersionNumber?: number;
    keyId?: string;
    byteSize?: number;
    createdAt: string;
    updatedAt: string;
    bindings: ProjectSecretBinding[];
};
export type ListProjectSecretsResponse = {
    secrets: ProjectSecretMetadata[];
};
export type DeleteProjectSecretResponse = {
    deleted: boolean;
    secretId: string;
    deletedObjects: number;
};
export type CreateProjectSecretBindingRequest = {
    consumerService: string;
    scopeRef: string;
    companyId?: string;
};
export type RevokeProjectSecretBindingResponse = {
    revoked: boolean;
    bindingId: string;
};
/** Write-only project environment secret catalogue and consumer binding management. */
export declare class ProjectSecretsClient {
    private readonly request;
    constructor(request: ProjectSecretsRequester);
    /** Create or rotate a write-only project secret. Never returns or logs plaintext values. */
    putProjectSecret(projectId: string, envId: string, name: string, request: PutProjectSecretRequest, options?: ProjectSecretQueryOptions): Promise<ProjectSecretMetadata>;
    /** List redacted project secret metadata for an environment. */
    listProjectSecrets(projectId: string, envId: string, options?: ProjectSecretQueryOptions): Promise<ListProjectSecretsResponse>;
    /** Delete a project secret and erase encrypted objects. */
    deleteProjectSecret(projectId: string, envId: string, secretId: string, options?: ProjectSecretQueryOptions): Promise<DeleteProjectSecretResponse>;
    /** Bind a consumer service and scope reference to a project secret. */
    createProjectSecretBinding(projectId: string, envId: string, secretId: string, request: CreateProjectSecretBindingRequest, options?: ProjectSecretQueryOptions): Promise<ProjectSecretBinding>;
    /** Revoke a secret consumer binding. */
    revokeProjectSecretBinding(projectId: string, envId: string, secretId: string, bindingId: string, options?: ProjectSecretQueryOptions): Promise<RevokeProjectSecretBindingResponse>;
}
export {};
