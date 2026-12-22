import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthProjectDomainStatus } from "./admin-auth-project-domain";
import type { ApplicationPrincipalExport, AuthProjectDesiredState } from "./admin-auth-projects";
import { CustdClient } from "./index";

beforeEach(() => {
  vi.restoreAllMocks();
});

const owningUser = "01957abc-0000-7000-8000-0000000000aa";

function mockFetch(body: unknown): ReturnType<typeof vi.fn> {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  );
}

function newClient(fetchImpl: ReturnType<typeof vi.fn>): CustdClient {
  return new CustdClient({
    baseUrl: "http://localhost:8080",
    getToken: () => "admin-token",
    fetch: fetchImpl as unknown as typeof fetch,
  });
}

function sentRequest(fetchImpl: ReturnType<typeof vi.fn>, call = 0): { url: string; init: RequestInit } {
  const [url, init] = fetchImpl.mock.calls[call] ?? [];
  return { url: String(url), init: init as RequestInit };
}

const authProjectSummary = {
  projectId: "01957abc-0000-7000-8000-000000000001",
  slug: "hosting-eu",
  name: "Hosting EU",
  environmentId: "01957abc-0000-7000-8000-000000000002",
  environmentSlug: "production",
  identityMode: "isolated",
  companyUuid: "01957abc-0000-7000-8000-0000000000aa",
};

// The nested desired-state document a consumer builds from the named types alone.
const desiredState = {
  identityMode: "isolated",
  registrationPolicy: "invite_only",
  loginPaused: false,
  audiences: [
    {
      audience: "hosting-edge",
      publicClient: true,
      redirectUris: ["https://app.example.com/callback"],
      postLogoutRedirectUris: ["https://app.example.com/logout"],
      allowedOrigins: ["https://app.example.com"],
    },
  ],
  profileFields: [{ key: "contact_email", required: true, visibleToApplication: true, editableBy: "user" }],
} satisfies AuthProjectDesiredState;

describe("principal lifecycle", () => {
  const target = {
    projectId: "project/1",
    environmentId: "environment/1",
    directoryId: "directory/1",
    providerSubject: "subject/1",
  };
  const options = { owningUserUuid: owningUser, idempotencyKey: "principal-operation" };

  it.each(["suspend", "restore", "erase", "export"] as const)(
    "routes %s within the escaped principal boundary",
    async (action) => {
      const receipt = { principalId: "principal-1", status: "applied", countsRecorded: false };
      const fetchImpl = mockFetch(receipt);
      const client = newClient(fetchImpl);
      const result =
        action === "suspend"
          ? await client.admin.authProjects.suspendPrincipal(target, options)
          : action === "restore"
            ? await client.admin.authProjects.restorePrincipal(target, options)
            : action === "erase"
              ? await client.admin.authProjects.erasePrincipal(target, { confirm: true }, options)
              : await client.admin.authProjects.exportPrincipal(target, options);
      const { url, init } = sentRequest(fetchImpl);
      expect(url).toBe(
        "http://localhost:8080/api/v1/admin/auth-projects/project%2F1/environments/environment%2F1" +
          "/directories/directory%2F1/principals/subject%2F1/" +
          action,
      );
      expect(init.method).toBe(action === "export" ? "GET" : "POST");
      expect(init.headers).toMatchObject({ "X-Custd-Owning-User-UUID": owningUser });
      expect(result.principalId).toBe(receipt.principalId);
      if (action === "erase") {
        expect(JSON.parse(String(init.body))).toEqual({ confirm: true });
      } else {
        expect(init.body).toBeUndefined();
      }
    },
  );

  it("exports every identity with typed JSON traits and explicit completeness", async () => {
    const exported = {
      projectId: target.projectId,
      environmentId: target.environmentId,
      directoryId: target.directoryId,
      principalId: "principal-1",
      enabled: true,
      createdAt: "2026-10-08T00:00:00Z",
      identities: [
        {
          providerIssuer: "directory-one",
          providerSubject: "subject-one",
          traitsStatus: "included",
          traits: [
            { name: "verified", value: true },
            { name: "count", value: 3 },
            { name: "preferences", value: { nested: ["plain", null, false, 2] } },
          ],
        },
        { providerIssuer: "directory-two", providerSubject: "subject-two", traitsStatus: "incomplete", traits: null },
      ],
      memberships: [],
      profileValues: [],
    } satisfies ApplicationPrincipalExport;
    const fetchImpl = mockFetch(exported);
    const result = await newClient(fetchImpl).admin.authProjects.exportPrincipal(target, options);
    // A null traits list arrives empty; traitsStatus, not the list, says whether the set is complete.
    const [included, incomplete] = exported.identities;
    expect(result).toEqual({ ...exported, identities: [included, { ...incomplete, traits: [] }] });
    expect(result.identities?.[0]?.traits?.[0]?.value).toBe(true);
    expect(result.identities?.[1]?.traitsStatus).toBe("incomplete");
  });

  it.each(["suspend", "restore", "erase"] as const)(
    "refuses %s without an idempotency key before transport",
    async (action) => {
      const fetchImpl = mockFetch({});
      const client = newClient(fetchImpl);
      const invoke = () =>
        action === "suspend"
          ? client.admin.authProjects.suspendPrincipal(target)
          : action === "restore"
            ? client.admin.authProjects.restorePrincipal(target)
            : client.admin.authProjects.erasePrincipal(target, { confirm: true });
      await expect(invoke()).rejects.toThrow("idempotency key");
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );
});

describe("admin auth projects", () => {
  it("creates a project with the owning user header and idempotency key", async () => {
    const fetchImpl = mockFetch({
      project: authProjectSummary,
      operationId: "op-1",
      replayed: false,
      runtimeReady: true,
    });
    const client = newClient(fetchImpl);

    const creation = await client.admin.authProjects.createProject(
      {
        slug: "hosting-eu",
        name: "Hosting EU",
        environmentSlug: "production",
        identityMode: "isolated",
        audienceEntitlementMode: "organisation_membership",
      },
      { owningUserUuid: owningUser, idempotencyKey: "idem-1" },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe("http://localhost:8080/api/v1/admin/auth-projects");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer admin-token",
      "Idempotency-Key": "idem-1",
      "X-Custd-Owning-User-UUID": owningUser,
    });
    expect(JSON.parse(String(init.body))).toEqual({
      slug: "hosting-eu",
      name: "Hosting EU",
      environmentSlug: "production",
      identityMode: "isolated",
      audienceEntitlementMode: "organisation_membership",
    });
    expect(creation.operationId).toBe("op-1");
    expect(creation.replayed).toBe(false);
    expect(creation.runtimeReady).toBe(true);
    expect(creation.project.environmentId).toBe("01957abc-0000-7000-8000-000000000002");
    expect(creation.project.identityMode).toBe("isolated");
  });

  it("binds an unbound project to the owner's company without a body", async () => {
    const fetchImpl = mockFetch({ projectId: "project-1", companyUuid: "01957abc-0000-7000-8000-0000000000bb" });
    const client = newClient(fetchImpl);

    const binding = await client.admin.authProjects.bindProjectCompany("project-1", { owningUserUuid: owningUser });

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe("http://localhost:8080/api/v1/admin/auth-projects/project-1/company-binding");
    expect(init.method).toBe("POST");
    expect(init.body ?? undefined).toBeUndefined();
    expect(init.headers).not.toHaveProperty("Idempotency-Key");
    expect(binding.companyUuid).toBe("01957abc-0000-7000-8000-0000000000bb");
  });

  it("lists projects with the paging cursor", async () => {
    const fetchImpl = mockFetch({ projects: [authProjectSummary], nextAfter: "cursor-2" });
    const client = newClient(fetchImpl);

    const page = await client.admin.authProjects.listProjects("cursor-1", { owningUserUuid: owningUser });

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe("http://localhost:8080/api/v1/admin/auth-projects?after=cursor-1");
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({ "X-Custd-Owning-User-UUID": owningUser });
    expect(page.projects[0]?.slug).toBe("hosting-eu");
    expect(page.projects[0]?.companyUuid).toBe("01957abc-0000-7000-8000-0000000000aa");
    expect(page.nextAfter).toBe("cursor-2");
  });

  it("lists application principals with the opaque cursor and limit", async () => {
    const fetchImpl = mockFetch({
      principals: [
        {
          principalId: "01957abc-0000-7000-8000-0000000000c1",
          directoryId: "01957abc-0000-7000-8000-0000000000d1",
          providerSubject: "subject-1",
          enabled: true,
        },
      ],
      nextCursor: "cursor-2",
    });
    const client = newClient(fetchImpl);

    const page = await client.admin.authProjects.listPrincipals(
      "project-1",
      "environment-1",
      { cursor: "cursor-1", limit: 50 },
      { owningUserUuid: owningUser },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe(
      "http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1" +
        "/principals?cursor=cursor-1&limit=50",
    );
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({ "X-Custd-Owning-User-UUID": owningUser });
    expect(page.principals[0]?.providerSubject).toBe("subject-1");
    expect(page.principals[0]?.enabled).toBe(true);
    expect(page.nextCursor).toBe("cursor-2");
  });

  it("lists an empty principal page without a cursor", async () => {
    const fetchImpl = mockFetch({ principals: [] });
    const client = newClient(fetchImpl);

    const page = await client.admin.authProjects.listPrincipals("project-1", "environment-1");

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe(
      "http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/principals",
    );
    expect(init.method).toBe("GET");
    expect(page.principals).toEqual([]);
    expect(page.nextCursor).toBeUndefined();
  });

  it("round-trips an opaque cursor unchanged, including whitespace-only", async () => {
    const body = JSON.stringify({ principals: [] });
    const fetchImpl = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(body, { status: 200, headers: { "content-type": "application/json" } })),
      );
    const client = newClient(fetchImpl);

    await client.admin.authProjects.listPrincipals("project-1", "environment-1", {
      cursor: " cursor/2?x=+ ",
    });
    await client.admin.authProjects.listPrincipals("project-1", "environment-1", { cursor: "   " });

    const base = "http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/principals";
    expect(sentRequest(fetchImpl, 0).url).toBe(`${base}?cursor=%20cursor%2F2%3Fx%3D%2B%20`);
    expect(sentRequest(fetchImpl, 1).url).toBe(`${base}?cursor=%20%20%20`);
  });

  it("adds an environment to a project", async () => {
    const fetchImpl = mockFetch({ ...authProjectSummary, environmentId: "env-2", environmentSlug: "staging" });
    const client = newClient(fetchImpl);

    const environment = await client.admin.authProjects.createEnvironment(
      "project-1",
      { slug: "staging", name: "Staging", identityMode: "isolated", audienceEntitlementMode: "explicit_grants" },
      { owningUserUuid: owningUser },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe("http://localhost:8080/api/v1/admin/auth-projects/project-1/environments");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      slug: "staging",
      name: "Staging",
      identityMode: "isolated",
      audienceEntitlementMode: "explicit_grants",
    });
    expect(environment.environmentSlug).toBe("staging");
  });

  it("lists a principal's sessions", async () => {
    const fetchImpl = mockFetch({
      projectId: "project-1",
      environmentId: "environment-1",
      directoryId: "directory-1",
      principalId: "principal-1",
      sessions: [
        {
          sessionId: "session-1",
          active: true,
          authenticatedAt: "2026-10-01T00:00:00Z",
          authenticatorAssuranceLevel: "aal1",
          expiresAt: "2026-10-01T00:04:30Z",
          issuedAt: "2026-10-01T00:00:00Z",
        },
      ],
    });
    const client = newClient(fetchImpl);

    const inventory = await client.admin.authProjects.listPrincipalSessions(
      "project-1",
      "environment-1",
      "directory-1",
      "subject-1",
      { owningUserUuid: owningUser },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe(
      "http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1" +
        "/directories/directory-1/principals/subject-1/sessions",
    );
    expect(init.method).toBe("GET");
    expect(inventory.principalId).toBe("principal-1");
    expect(inventory.sessions[0]?.sessionId).toBe("session-1");
    expect(inventory.sessions[0]?.active).toBe(true);
    expect(inventory.sessions[0]?.authenticatorAssuranceLevel).toBe("aal1");
  });

  it("revokes one principal session", async () => {
    const fetchImpl = mockFetch({
      projectId: "project-1",
      directoryId: "directory-1",
      principalId: "principal-1",
      revoked: 1,
      sessionId: "session-1",
    });
    const client = newClient(fetchImpl);

    const revocation = await client.admin.authProjects.revokePrincipalSession(
      "project-1",
      "environment-1",
      "directory-1",
      "subject-1",
      { sessionId: "session-1" },
      { owningUserUuid: owningUser, idempotencyKey: "idem-2" },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe(
      "http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1" +
        "/directories/directory-1/principals/subject-1/sessions/revoke",
    );
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "Idempotency-Key": "idem-2" });
    expect(JSON.parse(String(init.body))).toEqual({ sessionId: "session-1" });
    expect(revocation.revoked).toBe(1);
    expect(revocation.sessionId).toBe("session-1");
  });

  it("revokes all principal sessions with an explicit confirmation", async () => {
    const fetchImpl = mockFetch({
      projectId: "project-1",
      directoryId: "directory-1",
      principalId: "principal-1",
      revoked: 3,
    });
    const client = newClient(fetchImpl);

    const revocation = await client.admin.authProjects.revokePrincipalSessions(
      "project-1",
      "environment-1",
      "directory-1",
      "subject-1",
      { confirm: true },
      { owningUserUuid: owningUser, idempotencyKey: "idem-3" },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe(
      "http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1" +
        "/directories/directory-1/principals/subject-1/sessions/revoke-all",
    );
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ confirm: true });
    expect(revocation.revoked).toBe(3);
  });

  it("revokes a principal membership", async () => {
    const fetchImpl = mockFetch({
      projectId: "project-1",
      environmentId: "environment-1",
      directoryId: "directory-1",
      principalId: "principal-1",
      organisationId: "organisation-1",
      removedAt: "2026-10-01T00:00:00Z",
      removed: true,
    });
    const client = newClient(fetchImpl);

    const revocation = await client.admin.authProjects.revokePrincipalMembership(
      "project-1",
      "environment-1",
      "directory-1",
      "subject-1",
      { organisationId: "organisation-1" },
      { owningUserUuid: owningUser },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe(
      "http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1" +
        "/directories/directory-1/principals/subject-1/memberships/revoke",
    );
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ organisationId: "organisation-1" });
    expect(revocation.removed).toBe(true);
    expect(revocation.organisationId).toBe("organisation-1");
  });

  it("rejects a missing idempotency key before sending", async () => {
    const fetchImpl = mockFetch({});
    const client = newClient(fetchImpl);

    await expect(
      client.admin.authProjects.createProject(
        {
          slug: "hosting-eu",
          name: "Hosting EU",
          environmentSlug: "production",
          identityMode: "isolated",
          audienceEntitlementMode: "organisation_membership",
        },
        { owningUserUuid: owningUser },
      ),
    ).rejects.toThrow("idempotency key is required");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("omits the owning user header for a human administrator", async () => {
    const fetchImpl = mockFetch({ projects: [] });
    const client = newClient(fetchImpl);

    await client.admin.authProjects.listProjects();

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe("http://localhost:8080/api/v1/admin/auth-projects");
    expect(init.headers).not.toHaveProperty("X-Custd-Owning-User-UUID");
  });

  it("applies the environment desired state with the owning user header and idempotency key", async () => {
    const fetchImpl = mockFetch({
      id: "op-1",
      kind: "project_auth_config_update",
      status: "applied",
      revision: 7,
      idempotencyKey: "idem-apply",
      appliedAt: "2026-10-07T00:00:00Z",
      replayed: false,
    });
    const client = newClient(fetchImpl);

    const operation = await client.admin.authProjects.applyEnvironmentDesiredState(
      "project-1",
      "environment-1",
      { desiredState, expectedRevision: 6 },
      { owningUserUuid: owningUser, idempotencyKey: "idem-apply" },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe("http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/apply");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer admin-token",
      "Idempotency-Key": "idem-apply",
      "X-Custd-Owning-User-UUID": owningUser,
    });
    expect(JSON.parse(String(init.body))).toEqual({ desiredState, expectedRevision: 6 });
    expect(operation.id).toBe("op-1");
    expect(operation.revision).toBe(7);
    expect(operation.replayed).toBe(false);
  });

  it("leaves out the realm fields an apply keeps and sends the empty values that clear them", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "op-1", revision: 7 }), { status: 200 }));
    const client = newClient(fetchImpl);
    const keeping = { identityMode: "isolated", registrationPolicy: "invite_only", audiences: null } as const;
    const clearing = {
      ...keeping,
      brandAccent: "",
      brandMode: "shared",
      brandPalette: "default",
      brandSupportUrl: "",
      brandPrivacyUrl: "",
      accountReturnUrl: "",
      accountReturnLabel: "",
      signInMethods: [],
      profileFields: [],
    } as const satisfies AuthProjectDesiredState;

    for (const state of [keeping, { ...clearing, loginPaused: false }] satisfies AuthProjectDesiredState[]) {
      await client.admin.authProjects.applyEnvironmentDesiredState(
        "project-1",
        "environment-1",
        { desiredState: state, expectedRevision: 6 },
        { idempotencyKey: "idem-apply" },
      );
    }

    expect(JSON.parse(String(sentRequest(fetchImpl, 0).init.body)).desiredState).toEqual(keeping);
    expect(JSON.parse(String(sentRequest(fetchImpl, 1).init.body)).desiredState).toEqual({
      ...clearing,
      loginPaused: false,
    });
  });

  it("previews the environment desired state", async () => {
    const fetchImpl = mockFetch({
      projectId: "project-1",
      environmentId: "environment-1",
      revision: 7,
      changes: [{ field: "desired.audiences", before: "[]", after: "[hosting-edge]" }],
      sideEffects: ["client_registration"],
      noOp: false,
    });
    const client = newClient(fetchImpl);

    const preview = await client.admin.authProjects.previewEnvironmentDesiredState(
      "project-1",
      "environment-1",
      { desiredState, expectedRevision: 6 },
      { owningUserUuid: owningUser },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe("http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/preview");
    expect(init.method).toBe("POST");
    expect(preview.changes?.[0]?.field).toBe("desired.audiences");
    expect(preview.sideEffects).toEqual(["client_registration"]);
    expect(preview.noOp).toBe(false);
  });

  it("reads the audience binding back from environment status", async () => {
    const fetchImpl = mockFetch({
      projectId: "project-1",
      environmentId: "environment-1",
      revision: 7,
      desired: desiredState,
      reconciled: true,
      reconcileNote: "",
      loginReady: false,
      loginNote: "",
      clientSync: {
        clientIds: ["custd-app-environment-1-hosting-edge"],
        revision: 7,
        checkedAt: "2026-10-07T00:00:00Z",
        current: true,
        registrations: [{ audience: "hosting-edge", clientId: "custd-app-environment-1-hosting-edge", observed: true }],
      },
    });
    const client = newClient(fetchImpl);

    const status = await client.admin.authProjects.getEnvironmentStatus("project-1", "environment-1", {
      owningUserUuid: owningUser,
    });

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe("http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/status");
    expect(init.method).toBe("GET");
    expect(status.environmentId).toBe("environment-1");
    expect(status.desired.audiences?.[0]?.audience).toBe("hosting-edge");
    expect(status.clientSync?.registrations?.[0]?.clientId).toBe("custd-app-environment-1-hosting-edge");
  });

  it("rejects a missing idempotency key on apply before sending", async () => {
    const fetchImpl = mockFetch({});
    const client = newClient(fetchImpl);

    await expect(
      client.admin.authProjects.applyEnvironmentDesiredState(
        "project-1",
        "environment-1",
        { desiredState, expectedRevision: 6 },
        { owningUserUuid: owningUser },
      ),
    ).rejects.toThrow("idempotency key is required");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("realm brand logo", () => {
  it("uploads the logo as a multipart form with no JSON content type", async () => {
    const fetchImpl = mockFetch({ contentType: "image/png", updatedAt: "", byteSize: 4, width: 1, height: 1 });
    const logo = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });

    await newClient(fetchImpl).admin.authProjects.setAuthProjectBrandLogo(
      "project-1",
      "environment-1",
      logo,
      "logo.png",
    );

    const { init } = sentRequest(fetchImpl);
    expect(init.body).toBeInstanceOf(FormData);
    const part = (init.body as FormData).get("logo") as File;
    expect(part.name).toBe("logo.png");
    expect(part.size).toBe(4);
    expect(init.headers).not.toHaveProperty("Content-Type");
  });

  it("uploads a favicon under its own field and route", async () => {
    const fetchImpl = mockFetch({ contentType: "image/png", updatedAt: "", byteSize: 1, width: 1, height: 1 });

    await newClient(fetchImpl).admin.authProjects.setAuthProjectBrandFavicon("p", "e", new Blob(["x"]), "icon.png");

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toMatch(/\/brand\/favicon$/);
    expect(((init.body as FormData).get("favicon") as File).name).toBe("icon.png");
  });
});

describe("realm auth domain", () => {
  it("reads a sign-in domain paused because its CNAME was removed", async () => {
    const fetchImpl = mockFetch({
      environmentId: "environment-1",
      host: "auth.example.com",
      issuer: "https://auth.example.com/",
      status: "dns-removed",
      lifecycle: "paused",
      intentRevision: 2,
      images: { expected: {}, running: {}, source: "release-default", convergence: "not-running" },
      dnsTarget: "edge.custd.com",
      createdAt: "2026-11-19T09:00:00Z",
    });

    const binding = await newClient(fetchImpl).admin.authProjects.getEnvironmentAuthDomain(
      "project-1",
      "environment-1",
      { owningUserUuid: owningUser },
    );

    const status: AuthProjectDomainStatus = "dns-removed";
    expect(binding.status).toBe(status);
    expect(binding.lifecycle).toBe("paused");
  });

  it("binds a hostname by host alone", async () => {
    const fetchImpl = mockFetch({
      environmentId: "environment-1",
      host: "auth.example.com",
      issuer: "https://auth.example.com/",
      status: "pending",
      lifecycle: "unclaimed",
      intentRevision: 1,
      images: { expected: {}, running: {}, source: "release-default", convergence: "converged" },
      dnsTarget: "edge.custd.com",
      createdAt: "2026-11-19T09:00:00Z",
    });

    const binding = await newClient(fetchImpl).admin.authProjects.bindEnvironmentAuthDomain(
      "project-1",
      "environment-1",
      { host: "auth.example.com" },
      { owningUserUuid: owningUser },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe("http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/domain");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({ host: "auth.example.com" });
    expect(binding.dnsTarget).toBe("edge.custd.com");
  });

  it("mints a platform-generated issuer hostname using label", async () => {
    const fetchImpl = mockFetch({
      environmentId: "environment-1",
      host: "acme-app.auth.custd.com",
      issuer: "https://acme-app.auth.custd.com/",
      status: "pending",
      lifecycle: "unclaimed",
      intentRevision: 1,
      images: { expected: {}, running: {}, source: "release-default", convergence: "converged" },
      createdAt: "2026-11-19T09:00:00Z",
    });

    const binding = await newClient(fetchImpl).admin.authProjects.mintEnvironmentAuthDomain(
      "project-1",
      "environment-1",
      { label: "acme-app" },
      { owningUserUuid: owningUser },
    );

    const { url, init } = sentRequest(fetchImpl);
    expect(url).toBe(
      "http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/domain/mint",
    );
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ label: "acme-app" });
    expect(binding.host).toBe("acme-app.auth.custd.com");
  });
});
