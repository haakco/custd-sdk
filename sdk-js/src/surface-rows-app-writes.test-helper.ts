import type { RowArea } from "./surface-conformance.test-helper.js";

const credentials = "admin-api GET /api/v1/admin/apps/{slug}/server-credentials";
const environmentCredentials = "admin-api GET /api/v1/admin/environments/{environmentId}/server-credentials";
const params = { slug: "slug-1" };
const occurredAt = "2026-11-20T06:00:00Z";

export const appWriteRows: RowArea = {
  rows: [
    {
      id: credentials,
      params,
      call: (c) => c.custd.admin.authProjects.listAppServerCredentials("slug-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/apps/{slug}/server-credentials",
      params,
      call: (c) => c.custd.admin.authProjects.createAppServerCredential("slug-1", { services: ["support"] }),
    },
    {
      id: "admin-api POST /api/v1/admin/apps/{slug}/server-credentials/{clientId}/replace",
      params: { slug: "slug-1", clientId: "clientId-1" },
      call: (c) => c.custd.admin.authProjects.replaceAppServerCredential("slug-1", "clientId-1"),
    },
    {
      id: "admin-api DELETE /api/v1/admin/apps/{slug}/server-credentials/{clientId}",
      params: { slug: "slug-1", clientId: "clientId-1" },
      call: (c) => c.custd.admin.authProjects.deleteAppServerCredential("slug-1", "clientId-1"),
    },
    {
      id: "admin-api PATCH /api/v1/admin/apps/{slug}/server-credentials/{clientId}",
      params: { slug: "slug-1", clientId: "clientId-1" },
      call: (c) =>
        c.custd.admin.authProjects.updateAppServerCredential("slug-1", "clientId-1", { services: ["support"] }),
    },
    {
      id: "admin-api GET /api/v1/admin/platform/app-server-credentials/scope-audit",
      call: (c) => c.custd.admin.authProjects.auditAppServerCredentialScopes(),
    },
    {
      id: "admin-api DELETE /api/v1/admin/apps/{slug}/hosting",
      params,
      call: (c) => c.custd.admin.authProjects.removeHostedAppOnly("slug-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/apps/{slug}/native-sign-in",
      params,
      call: (c) =>
        c.custd.admin.authProjects.setAppNativeSignIn(
          "slug-1",
          { enabled: true, customScheme: "acme", expectedRevision: 3 },
          { idempotencyKey: "idempotency-key-1" },
        ),
    },
    {
      id: environmentCredentials,
      params: { environmentId: "environmentId-1" },
      call: (c) => c.custd.admin.authProjects.listEnvironmentServerCredentials("environmentId-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/environments/{environmentId}/server-credentials",
      params: { environmentId: "environmentId-1" },
      call: (c) =>
        c.custd.admin.authProjects.createEnvironmentServerCredential("environmentId-1", { services: ["support"] }),
    },
    {
      id: "admin-api PATCH /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}",
      params: { environmentId: "environmentId-1", clientId: "clientId-1" },
      call: (c) =>
        c.custd.admin.authProjects.updateEnvironmentServerCredential("environmentId-1", "clientId-1", {
          services: ["support"],
        }),
    },
    {
      id: "admin-api DELETE /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}",
      params: { environmentId: "environmentId-1", clientId: "clientId-1" },
      call: (c) => c.custd.admin.authProjects.deleteEnvironmentServerCredential("environmentId-1", "clientId-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}/replace",
      params: { environmentId: "environmentId-1", clientId: "clientId-1" },
      call: (c) => c.custd.admin.authProjects.replaceEnvironmentServerCredential("environmentId-1", "clientId-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/apps/{slug}/audit-events",
      params,
      call: (c) =>
        c.custd.admin.authProjects.recordAppAuditEvents("slug-1", {
          events: [
            {
              eventId: "event-1",
              action: "case.close",
              resourceType: "case",
              resourceId: "case-1",
              outcome: "success",
              occurredAt,
            },
          ],
        }),
    },
    {
      id: "admin-api POST /api/v1/admin/apps/{slug}/usage",
      params,
      call: (c) =>
        c.custd.admin.authProjects.recordAppUsage("slug-1", {
          facts: [{ sequence: 1, meter: "cases", unit: "count", quantity: 1, occurredAt }],
        }),
    },
    {
      id: "admin-api POST /api/v1/admin/apps/{slug}/principal-authority",
      params,
      call: (c) =>
        c.custd.admin.authProjects.checkAppPrincipalAuthority("slug-1", {
          organisationId: "org-1",
          principalId: "principal-1",
        }),
    },
  ],
  decoded: [credentials, environmentCredentials],
};
