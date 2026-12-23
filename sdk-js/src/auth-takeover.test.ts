import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type {
  AuthProjectEnvironmentOrganisation,
  EnvironmentAccountWebhook,
  EnvironmentAccountWebhookUpsertRequest,
  OrganisationPolicyUpdateRequest,
  PrincipalImportRequest,
  PrincipalImportResponse,
} from "./admin-auth-project-calls";
import { parsePrincipalImportCsv } from "./admin-auth-projects";
import { CustdClient } from "./index";

type AuthTakeoverFixture = {
  importRequest: PrincipalImportRequest;
  importResponse: PrincipalImportResponse;
  updateOrganisationRequest: OrganisationPolicyUpdateRequest;
  accountWebhookUpsertRequest: EnvironmentAccountWebhookUpsertRequest;
  accountWebhook: EnvironmentAccountWebhook;
};

const fixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/auth-takeover.json", import.meta.url), "utf8"),
) as AuthTakeoverFixture;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("auth takeover operations", () => {
  it("parses principal import CSV including quoted fields and snake_case headers", () => {
    const csv = [
      "email,first_name,last_name,password_hash,organisation_id,roles",
      'alice@example.com,"Alice, MD",Clinician,$2b$10$hash,org-1,"admin;clinician"',
      "bob@example.com,Bob,Nurse,,org-1,member",
    ].join("\r\n");

    expect(parsePrincipalImportCsv(csv)).toEqual([
      {
        email: "alice@example.com",
        firstName: "Alice, MD",
        lastName: "Clinician",
        passwordHash: "$2b$10$hash",
        organisationId: "org-1",
        roles: ["admin", "clinician"],
      },
      {
        email: "bob@example.com",
        firstName: "Bob",
        lastName: "Nurse",
        organisationId: "org-1",
        roles: ["member"],
      },
    ]);
  });

  it("imports principals (JSON and CSV), updates org MFA policy, and gets/upserts account webhooks", async () => {
    const orgResp: AuthProjectEnvironmentOrganisation = {
      organisationId: "org-1",
      slug: "acme",
      name: "Acme",
      identityPoolId: "pool-1",
      mfaRequired: true,
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(fixture.importResponse, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.importResponse, 200))
      .mockResolvedValueOnce(jsonResponse(orgResp, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.accountWebhook, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.accountWebhook, 200));

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "admin-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    const projectId = fixture.importResponse.projectId;
    const envId = fixture.importResponse.environmentId;

    expect(
      await client.admin.authProjects.importApplicationPrincipals(projectId, envId, fixture.importRequest),
    ).toEqual(fixture.importResponse);
    expect(
      await client.admin.authProjects.importApplicationPrincipals(
        projectId,
        envId,
        "email,firstName,lastName,role\nalice@example.com,Alice,Clinician,member\n",
      ),
    ).toEqual(fixture.importResponse);
    expect(
      await client.admin.authProjects.updateAuthProjectOrganisation(
        projectId,
        envId,
        "org-1",
        fixture.updateOrganisationRequest,
      ),
    ).toEqual(orgResp);
    expect(await client.admin.authProjects.getAuthProjectAccountWebhook(projectId, envId)).toEqual(
      fixture.accountWebhook,
    );
    expect(
      await client.admin.authProjects.upsertAuthProjectAccountWebhook(
        projectId,
        envId,
        fixture.accountWebhookUpsertRequest,
      ),
    ).toEqual(fixture.accountWebhook);

    const calls = fetchImpl.mock.calls.map(([url, init]) => [String(url), (init as RequestInit).method]);
    const base = `http://localhost:8080/api/v1/admin/auth-projects/${projectId}/environments/${envId}`;
    expect(calls).toEqual([
      [`${base}/principals/import`, "POST"],
      [`${base}/principals/import`, "POST"],
      [`${base}/organisations/org-1`, "PATCH"],
      [`${base}/account-webhooks`, "GET"],
      [`${base}/account-webhooks`, "PUT"],
    ]);
  });
});
