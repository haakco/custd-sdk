/** Write-only project environment secret catalogue and consumer binding management. */
export class ProjectSecretsClient {
    constructor(request) {
        this.request = request;
    }
    /** Create or rotate a write-only project secret. Never returns or logs plaintext values. */
    putProjectSecret(projectId, envId, name, request, options) {
        const query = companyIdQuery(options?.companyId);
        return this.request("PUT", `${secretsPath(projectId, envId)}/${encodeURIComponent(name)}${query}`, request, stripCompanyId(options));
    }
    /** List redacted project secret metadata for an environment. */
    listProjectSecrets(projectId, envId, options) {
        const query = companyIdQuery(options?.companyId);
        return this.request("GET", `${secretsPath(projectId, envId)}${query}`, undefined, stripCompanyId(options));
    }
    /** Delete a project secret and erase encrypted objects. */
    deleteProjectSecret(projectId, envId, secretId, options) {
        const query = companyIdQuery(options?.companyId);
        return this.request("DELETE", `${secretsPath(projectId, envId)}/${encodeURIComponent(secretId)}${query}`, undefined, stripCompanyId(options));
    }
    /** Bind a consumer service and scope reference to a project secret. */
    createProjectSecretBinding(projectId, envId, secretId, request, options) {
        const query = companyIdQuery(options?.companyId);
        return this.request("POST", `${secretsPath(projectId, envId)}/${encodeURIComponent(secretId)}/bindings${query}`, request, stripCompanyId(options));
    }
    /** Revoke a secret consumer binding. */
    revokeProjectSecretBinding(projectId, envId, secretId, bindingId, options) {
        const query = companyIdQuery(options?.companyId);
        return this.request("DELETE", `${secretsPath(projectId, envId)}/${encodeURIComponent(secretId)}/bindings/${encodeURIComponent(bindingId)}${query}`, undefined, stripCompanyId(options));
    }
}
function secretsPath(projectId, envId) {
    return `/project-secrets/projects/${encodeURIComponent(projectId)}/environments/${encodeURIComponent(envId)}/secrets`;
}
function companyIdQuery(companyId) {
    return companyId ? `?companyId=${encodeURIComponent(companyId)}` : "";
}
function stripCompanyId(options) {
    if (!options)
        return undefined;
    return {
        signal: options.signal,
        idempotencyKey: options.idempotencyKey,
        owningUserUuid: options.owningUserUuid,
        metadata: options.metadata,
    };
}
