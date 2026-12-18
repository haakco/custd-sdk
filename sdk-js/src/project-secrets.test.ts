import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { CustdClient } from "./index";
import type {
  CreateProjectSecretBindingRequest,
  DeleteProjectSecretResponse,
  ListProjectSecretsResponse,
  ProjectSecretBinding,
  ProjectSecretMetadata,
  PutProjectSecretRequest,
  RevokeProjectSecretBindingResponse,
} from "./project-secrets";

type ProjectSecretsFixture = {
  putSecretRequest: PutProjectSecretRequest;
  secretMetadata: ProjectSecretMetadata;
  listSecretsResponse: ListProjectSecretsResponse;
  deleteSecretResponse: DeleteProjectSecretResponse;
  createBindingRequest: CreateProjectSecretBindingRequest;
  bindingMetadata: ProjectSecretBinding;
  revokeBindingResponse: RevokeProjectSecretBindingResponse;
};

const fixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/project-secrets.json", import.meta.url), "utf8"),
) as ProjectSecretsFixture;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("ProjectSecretsClient", () => {
  it("puts, lists, deletes secrets and manages bindings without returning secret plaintext", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(fixture.secretMetadata, 201))
      .mockResolvedValueOnce(jsonResponse({ secrets: null }, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.bindingMetadata, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.revokeBindingResponse, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.deleteSecretResponse, 200));

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "app-server-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    const projectId = fixture.secretMetadata.projectId;
    const envId = fixture.secretMetadata.environmentId;
    const secretId = fixture.secretMetadata.secretId;
    const bindingId = fixture.bindingMetadata.bindingId;
    const companyId = fixture.secretMetadata.companyId;

    const saved = await client.projectSecrets.putProjectSecret(
      projectId,
      envId,
      "openai-vision",
      fixture.putSecretRequest,
      { companyId },
    );
    expect(saved).toEqual(fixture.secretMetadata);
    expect("value" in saved).toBe(false);

    expect((await client.projectSecrets.listProjectSecrets(projectId, envId, { companyId })).secrets).toEqual([]);
    expect(
      await client.projectSecrets.createProjectSecretBinding(projectId, envId, secretId, fixture.createBindingRequest, {
        companyId,
      }),
    ).toEqual(fixture.bindingMetadata);
    expect(
      await client.projectSecrets.revokeProjectSecretBinding(projectId, envId, secretId, bindingId, { companyId }),
    ).toEqual(fixture.revokeBindingResponse);
    expect(await client.projectSecrets.deleteProjectSecret(projectId, envId, secretId, { companyId })).toEqual(
      fixture.deleteSecretResponse,
    );

    const calls = fetchImpl.mock.calls.map(([url, init]) => [String(url), (init as RequestInit).method]);
    const base = `http://localhost:8080/api/v1/project-secrets/projects/${projectId}/environments/${envId}/secrets`;
    const qs = `?companyId=${encodeURIComponent(companyId)}`;
    expect(calls).toEqual([
      [`${base}/openai-vision${qs}`, "PUT"],
      [`${base}${qs}`, "GET"],
      [`${base}/${secretId}/bindings${qs}`, "POST"],
      [`${base}/${secretId}/bindings/${bindingId}${qs}`, "DELETE"],
      [`${base}/${secretId}${qs}`, "DELETE"],
    ]);
  });
});
