import type { RequestOptions } from "./index.js";

type ProjectSecretsRequester = <T>(
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
) => Promise<T>;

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
export class ProjectSecretsClient {
  constructor(private readonly request: ProjectSecretsRequester) {}

  /** Create or rotate a write-only project secret. Never returns or logs plaintext values. */
  putProjectSecret(
    projectId: string,
    envId: string,
    name: string,
    request: PutProjectSecretRequest,
    options?: ProjectSecretQueryOptions,
  ): Promise<ProjectSecretMetadata> {
    const query = companyIdQuery(options?.companyId);
    return this.request<ProjectSecretMetadata>(
      "PUT",
      `${secretsPath(projectId, envId)}/${encodeURIComponent(name)}${query}`,
      request,
      stripCompanyId(options),
    );
  }

  /** List redacted project secret metadata for an environment. */
  listProjectSecrets(
    projectId: string,
    envId: string,
    options?: ProjectSecretQueryOptions,
  ): Promise<ListProjectSecretsResponse> {
    const query = companyIdQuery(options?.companyId);
    return this.request<ListProjectSecretsResponse>(
      "GET",
      `${secretsPath(projectId, envId)}${query}`,
      undefined,
      stripCompanyId(options),
    );
  }

  /** Delete a project secret and erase encrypted objects. */
  deleteProjectSecret(
    projectId: string,
    envId: string,
    secretId: string,
    options?: ProjectSecretQueryOptions,
  ): Promise<DeleteProjectSecretResponse> {
    const query = companyIdQuery(options?.companyId);
    return this.request<DeleteProjectSecretResponse>(
      "DELETE",
      `${secretsPath(projectId, envId)}/${encodeURIComponent(secretId)}${query}`,
      undefined,
      stripCompanyId(options),
    );
  }

  /** Bind a consumer service and scope reference to a project secret. */
  createProjectSecretBinding(
    projectId: string,
    envId: string,
    secretId: string,
    request: CreateProjectSecretBindingRequest,
    options?: ProjectSecretQueryOptions,
  ): Promise<ProjectSecretBinding> {
    const query = companyIdQuery(options?.companyId);
    return this.request<ProjectSecretBinding>(
      "POST",
      `${secretsPath(projectId, envId)}/${encodeURIComponent(secretId)}/bindings${query}`,
      request,
      stripCompanyId(options),
    );
  }

  /** Revoke a secret consumer binding. */
  revokeProjectSecretBinding(
    projectId: string,
    envId: string,
    secretId: string,
    bindingId: string,
    options?: ProjectSecretQueryOptions,
  ): Promise<RevokeProjectSecretBindingResponse> {
    const query = companyIdQuery(options?.companyId);
    return this.request<RevokeProjectSecretBindingResponse>(
      "DELETE",
      `${secretsPath(projectId, envId)}/${encodeURIComponent(secretId)}/bindings/${encodeURIComponent(bindingId)}${query}`,
      undefined,
      stripCompanyId(options),
    );
  }
}

function secretsPath(projectId: string, envId: string): string {
  return `/project-secrets/projects/${encodeURIComponent(projectId)}/environments/${encodeURIComponent(envId)}/secrets`;
}

function companyIdQuery(companyId?: string): string {
  return companyId ? `?companyId=${encodeURIComponent(companyId)}` : "";
}

function stripCompanyId(options?: ProjectSecretQueryOptions): RequestOptions | undefined {
  if (!options) return undefined;
  return {
    signal: options.signal,
    idempotencyKey: options.idempotencyKey,
    owningUserUuid: options.owningUserUuid,
    metadata: options.metadata,
  };
}
