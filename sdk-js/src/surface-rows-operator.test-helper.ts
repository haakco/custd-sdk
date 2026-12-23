import { type RowArea, usageWindow } from "./surface-conformance.test-helper";

const idempotent = { idempotencyKey: "idempotency-key-1" };

export const operatorRows: RowArea = {
  rows: [
    {
      id: "admin-api GET /api/v1/admin/impersonation-sessions",
      call: (c) => c.custd.admin.impersonation.list(),
    },
    {
      id: "admin-api POST /api/v1/admin/impersonation-sessions",
      call: (c) =>
        c.custd.admin.impersonation.start({
          companySlug: "example",
          expiresAt: "example",
          reason: "example",
          targetUserUuid: "example",
        }),
    },
    {
      id: "admin-api POST /api/v1/admin/impersonation-sessions/{impersonationSessionUuid}/stop",
      params: { impersonationSessionUuid: "session-1" },
      call: (c) => c.custd.admin.impersonation.stop("session-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/impersonation-sessions/{impersonationSessionUuid}/terminate",
      params: { impersonationSessionUuid: "session-1" },
      call: (c) => c.custd.admin.impersonation.terminate("session-1"),
    },
    { id: "admin-api GET /api/v1/admin/system/status", call: (c) => c.custd.admin.system.status() },
    { id: "admin-api GET /api/v1/admin/jobs", call: (c) => c.custd.admin.system.listJobs() },
    {
      id: "admin-api POST /api/v1/admin/jobs/{jobId}/retry",
      params: { jobId: "42" },
      call: (c) => c.custd.admin.system.retryJob(42),
    },
    {
      id: "admin-api POST /api/v1/admin/auth-directory-stores/{ref}/erase-approval",
      params: { ref: "kratos-dir-3" },
      call: (c) => c.custd.admin.system.approveDirectoryStoreErase("kratos-dir-3", "retired"),
    },
    { id: "admin-api GET /api/v1/admin/scheduled-tasks", call: (c) => c.custd.admin.system.listScheduledTasks() },
    {
      id: "admin-api GET /api/v1/admin/scheduled-tasks/{taskName}",
      params: { taskName: "task-1" },
      call: (c) => c.custd.admin.system.getScheduledTask("task-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/scheduled-tasks/{taskName}/run",
      params: { taskName: "task-1" },
      call: (c) => c.custd.admin.system.runScheduledTask("task-1", { force: true }),
    },
    {
      id: "admin-api POST /api/v1/admin/scheduled-tasks/{taskName}/pause",
      params: { taskName: "task-1" },
      call: (c) => c.custd.admin.system.pauseScheduledTask("task-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/scheduled-tasks/{taskName}/resume",
      params: { taskName: "task-1" },
      call: (c) => c.custd.admin.system.resumeScheduledTask("task-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/scheduled-task-runs/{runUuid}/retry",
      params: { runUuid: "run-1" },
      call: (c) => c.custd.admin.system.retryScheduledTaskRun("run-1"),
    },
    { id: "admin-api GET /api/v1/admin/bootstrap", call: (c) => c.custd.admin.system.getBootstrap() },
    {
      id: "admin-api POST /api/v1/admin/bootstrap",
      call: (c) =>
        c.custd.admin.system.submitBootstrap({
          contactEmail: "person@example.com",
          note: "example",
          proofs: [{ kind: "dns_txt", observedAt: "2026-11-20T06:00:00Z", value: "example" }],
        }),
    },
    {
      id: "admin-api GET /api/v1/admin/environment-policy",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.environmentPolicy.get("acme"),
    },
    {
      id: "admin-api PATCH /api/v1/admin/environment-policy",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.environmentPolicy.update({ autoCreateEnvironments: true }, "acme"),
    },
    {
      id: "admin-api GET /api/v1/admin/machine-access",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.machineAccess.get("acme"),
    },
    {
      id: "admin-api PUT /api/v1/admin/machine-access",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.machineAccess.update({ allowSupportAutomation: true }, "acme"),
    },
    {
      id: "admin-api GET /api/v1/admin/machine-access/clients/{clientId}",
      params: { clientId: "client-1" },
      call: (c) => c.custd.admin.machineAccess.getOverride("client-1"),
    },
    {
      id: "admin-api PUT /api/v1/admin/machine-access/clients/{clientId}",
      params: { clientId: "client-1" },
      call: (c) =>
        c.custd.admin.machineAccess.updateOverride("client-1", { areas: [{ area: "sites", state: "allowed" }] }),
    },
    {
      id: "admin-api GET /api/v1/admin/machine-access/clients/{clientId}/effective",
      params: { clientId: "client-1" },
      call: (c) => c.custd.admin.machineAccess.getEffective("client-1"),
    },
    { id: "admin-api GET /api/v1/admin/rls/status", call: (c) => c.custd.admin.rls.status() },
    {
      id: "admin-api POST /api/v1/admin/rls/reconciliation-plans",
      call: (c) =>
        c.custd.admin.rls.createPlan({ expires_in_seconds: 1, git_commit: "example", label: "example" }, idempotent),
    },
    {
      id: "admin-api POST /api/v1/admin/rls/reconciliation-plans/{planUuid}/execute",
      params: { planUuid: "plan-1" },
      call: (c) => c.custd.admin.rls.executePlan("plan-1", {}, idempotent),
    },
    {
      id: "admin-api GET /api/v1/admin/rls/reconciliation-plans/{planUuid}/proof",
      params: { planUuid: "plan-1" },
      call: (c) => c.custd.admin.rls.getPlanProof("plan-1"),
    },
    {
      id: "admin-api GET /api/v1/admin/oauth-client-admissions",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.oauthClientAdmissions.list("acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/review",
      params: { admissionUuid: "admission-1" },
      call: (c) => c.custd.admin.oauthClientAdmissions.review("admission-1", { companySlug: "acme" }),
    },
    {
      id: "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/approve",
      params: { admissionUuid: "admission-1" },
      call: (c) =>
        c.custd.admin.oauthClientAdmissions.approve("admission-1", {
          clientId: "example",
          companySlug: "example",
          expectedRevision: 1,
          grants: [{ resourceUri: "example", scopes: ["example"] }],
          securityRevision: "example",
        }),
    },
    {
      id: "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/revoke",
      params: { admissionUuid: "admission-1" },
      call: (c) =>
        c.custd.admin.oauthClientAdmissions.revoke("admission-1", { companySlug: "acme", expectedRevision: 1 }),
    },
    { id: "admin-api GET /api/v1/admin/sdk-usage", call: (c) => c.custd.admin.sdkUsage.list() },
    {
      id: "admin-api PUT /api/v1/admin/sdk-usage/deprecations/{sdk}/{versionScope}",
      params: { sdk: "js", versionScope: "3.x" },
      call: (c) => c.custd.admin.sdkUsage.putDeprecation("js", "3.x", { recommendedVersion: "4.0.0", note: "upgrade" }),
    },
    {
      id: "admin-api DELETE /api/v1/admin/sdk-usage/deprecations/{sdk}/{versionScope}",
      params: { sdk: "js", versionScope: "3.x" },
      call: (c) => c.custd.admin.sdkUsage.deleteDeprecation("js", "3.x"),
    },
    {
      id: "admin-api GET /api/v1/admin/ingest/claims/{tenantSlug}",
      params: { tenantSlug: "acme" },
      query: { limit: "10" },
      call: (c) => c.custd.admin.ingestClaims.list("acme", 10),
    },
    {
      id: "admin-api POST /api/v1/admin/ingest/claims/{tenantSlug}/{objectUuid}/retry",
      params: { tenantSlug: "acme", objectUuid: "object-1" },
      call: (c) => c.custd.admin.ingestClaims.retry("acme", "object-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/ingest/claims/{tenantSlug}/{objectUuid}/terminal",
      params: { tenantSlug: "acme", objectUuid: "object-1" },
      call: (c) => c.custd.admin.ingestClaims.markTerminal("acme", "object-1", { failureClass: "corrupt" }),
    },
    {
      id: "admin-api GET /api/v1/admin/accounting/evidence",
      query: { limit: "5" },
      call: (c) => c.custd.admin.accountingEvidence.list({ asOf: "2026-11-20T06:00:00Z", limit: 5 }),
    },
    {
      id: "admin-api POST /api/v1/admin/accounting/evidence",
      call: (c) =>
        c.custd.admin.accountingEvidence.create({
          auditCorrelationId: "example",
          balance: 1.5,
          delta: 1.5,
          effectiveAt: "2026-11-20T06:00:00Z",
          id: "example",
          kind: "purchase",
          observedAt: "2026-11-20T06:00:00Z",
          quantity: 1.5,
          reason: "example",
          supersedesId: "example",
          targetId: "example",
          targetKind: "purchase",
          unit: "W",
        }),
    },
    {
      id: "admin-api GET /api/v1/admin/usage",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.usage.listUsage({ companySlug: "acme", ...usageWindow }),
    },
    {
      id: "admin-api GET /api/v1/admin/usage/export",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.usage.exportUsage({ companySlug: "acme", ...usageWindow }),
    },
    { id: "admin-api GET /api/v1/admin/storage-usage", call: (c) => c.custd.admin.usage.listStorageUsage() },
    { id: "admin-api GET /api/v1/admin/storage-usage/me", call: (c) => c.custd.admin.usage.getRetainedUsage() },
    { id: "admin-api GET /api/v1/admin/user-roles", call: (c) => c.custd.admin.users.listRoles() },
    {
      id: "admin-api GET /api/v1/admin/company-roles",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.companyRoles.list("acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/company-roles",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.companyRoles.create({ slug: "support", name: "Support" }, "acme"),
    },
    {
      id: "admin-api GET /api/v1/admin/company-roles/{roleSlug}",
      params: { roleSlug: "support" },
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.companyRoles.get("support", "acme"),
    },
    {
      id: "admin-api PUT /api/v1/admin/company-roles/{roleSlug}",
      params: { roleSlug: "support" },
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.companyRoles.update("support", { name: "Support" }, "acme"),
    },
    {
      id: "admin-api DELETE /api/v1/admin/company-roles/{roleSlug}",
      params: { roleSlug: "support" },
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.companyRoles.delete("support", "acme"),
    },
    { id: "admin-api GET /api/v1/admin/superusers", call: (c) => c.custd.admin.superusers.list() },
    {
      id: "admin-api PUT /api/v1/admin/superusers/{userUuid}",
      params: { userUuid: "userUuid-1" },
      call: (c) => c.custd.admin.superusers.grant("userUuid-1"),
    },
    {
      id: "admin-api DELETE /api/v1/admin/superusers/{userUuid}",
      params: { userUuid: "userUuid-1" },
      call: (c) => c.custd.admin.superusers.remove("userUuid-1"),
    },
    {
      id: "admin-api GET /api/v1/admin/protected-domains",
      query: { search: "a", source: "ranking", limit: "1", offset: "1" },
      call: (c) => c.custd.admin.protectedDomains.list({ search: "a", source: "ranking", limit: 1, offset: 1 }),
    },
    {
      id: "admin-api POST /api/v1/admin/protected-domains",
      call: (c) => c.custd.admin.protectedDomains.add({ name: "example", reason: "example" }),
    },
    {
      id: "admin-api GET /api/v1/admin/protected-domains/held",
      call: (c) => c.custd.admin.protectedDomains.listHeldNames(),
    },
    {
      id: "admin-api DELETE /api/v1/admin/protected-domains/{uuid}",
      params: { uuid: "u-1" },
      call: (c) => c.custd.admin.protectedDomains.remove("u-1", "r"),
    },
    {
      id: "admin-api GET /api/v1/admin/protected-domain-exceptions",
      query: { search: "a", limit: "1", offset: "1" },
      call: (c) => c.custd.admin.protectedDomains.listExceptions({ search: "a", limit: 1, offset: 1 }),
    },
    {
      id: "admin-api POST /api/v1/admin/protected-domain-exceptions",
      call: (c) =>
        c.custd.admin.protectedDomains.allowException({ companySlug: "example", name: "example", reason: "example" }),
    },
    {
      id: "admin-api DELETE /api/v1/admin/protected-domain-exceptions/{uuid}",
      params: { uuid: "u-1" },
      call: (c) => c.custd.admin.protectedDomains.withdrawException("u-1", "r"),
    },
    {
      id: "admin-api GET /api/v1/protected-domains/export",
      call: (c) => c.custd.admin.protectedDomainSync.export(),
    },
    {
      id: "admin-api POST /api/v1/protected-domains",
      call: (c) =>
        c.custd.admin.protectedDomainSync.add({ name: "example", reason: "example", staffReference: "example" }),
    },
    {
      id: "admin-api DELETE /api/v1/protected-domains/{name}",
      params: { name: "absa.co.za" },
      call: (c) =>
        c.custd.admin.protectedDomainSync.remove("absa.co.za", { reason: "example", staffReference: "example" }),
    },
    { id: "admin-api GET /api/v1/domains", call: (c) => c.custd.admin.domains.list({ companySlug: "acme" }) },
    {
      id: "admin-api POST /api/v1/domains",
      call: (c) => c.custd.admin.domains.add({ name: "example.com" }, { companySlug: "acme" }),
    },
    {
      id: "admin-api GET /api/v1/domains/{domainUuid}",
      params: { domainUuid: "u-1" },
      call: (c) => c.custd.admin.domains.get("u-1", { companySlug: "acme" }),
    },
    {
      id: "admin-api DELETE /api/v1/domains/{domainUuid}",
      params: { domainUuid: "u-1" },
      call: (c) => c.custd.admin.domains.remove("u-1", { companySlug: "acme" }),
    },
    {
      id: "admin-api POST /api/v1/domains/{domainUuid}/check",
      params: { domainUuid: "u-1" },
      call: (c) => c.custd.admin.domains.check("u-1", { companySlug: "acme" }),
    },
    {
      id: "admin-api POST /api/v1/domains/{domainUuid}/approval",
      params: { domainUuid: "u-1" },
      call: (c) => c.custd.admin.domains.approve("u-1", { companySlug: "acme" }),
    },
    {
      id: "admin-api DELETE /api/v1/domains/{domainUuid}/approval",
      params: { domainUuid: "u-1" },
      call: (c) => c.custd.admin.domains.withdrawApproval("u-1", { companySlug: "acme" }),
    },
    {
      id: "admin-api GET /api/v1/domains/{domainUuid}/take-over",
      params: { domainUuid: "u-1" },
      call: (c) => c.custd.admin.domains.previewTakeover("u-1", { companySlug: "acme" }),
    },
    {
      id: "admin-api POST /api/v1/domains/{domainUuid}/take-over",
      params: { domainUuid: "u-1" },
      call: (c) => c.custd.admin.domains.takeOver("u-1", { companySlug: "acme" }),
    },
    {
      id: "admin-api GET /api/v1/admin/domain-holders",
      query: { name: "www.example.com" },
      call: (c) => c.custd.admin.domainReleases.listDomainHolders("www.example.com"),
    },
    {
      id: "admin-api POST /api/v1/admin/domain-releases",
      call: (c) =>
        c.custd.admin.domainReleases.releaseDomain({ name: "www.example.com", companySlug: "acme", reason: "r" }),
    },
  ],
  decoded: [
    "admin-api GET /api/v1/admin/protected-domains",
    "admin-api POST /api/v1/admin/protected-domains",
    "admin-api GET /api/v1/admin/protected-domains/held",
    "admin-api GET /api/v1/admin/protected-domain-exceptions",
    "admin-api POST /api/v1/admin/protected-domain-exceptions",
    "admin-api GET /api/v1/protected-domains/export",
    "admin-api POST /api/v1/protected-domains",
    "admin-api GET /api/v1/domains",
    "admin-api POST /api/v1/domains",
    "admin-api GET /api/v1/domains/{domainUuid}",
    "admin-api POST /api/v1/domains/{domainUuid}/check",
    "admin-api POST /api/v1/domains/{domainUuid}/approval",
    "admin-api DELETE /api/v1/domains/{domainUuid}/approval",
    "admin-api GET /api/v1/domains/{domainUuid}/take-over",
    "admin-api POST /api/v1/domains/{domainUuid}/take-over",
    "admin-api GET /api/v1/admin/domain-holders",
    "admin-api POST /api/v1/admin/domain-releases",
    "admin-api GET /api/v1/admin/accounting/evidence",
    "admin-api GET /api/v1/admin/bootstrap",
    "admin-api GET /api/v1/admin/environment-policy",
    "admin-api GET /api/v1/admin/ingest/claims/{tenantSlug}",
    "admin-api GET /api/v1/admin/jobs",
    "admin-api GET /api/v1/admin/machine-access",
    "admin-api GET /api/v1/admin/machine-access/clients/{clientId}",
    "admin-api GET /api/v1/admin/machine-access/clients/{clientId}/effective",
    "admin-api GET /api/v1/admin/oauth-client-admissions",
    "admin-api GET /api/v1/admin/rls/reconciliation-plans/{planUuid}/proof",
    "admin-api GET /api/v1/admin/rls/status",
    "admin-api GET /api/v1/admin/scheduled-tasks",
    "admin-api GET /api/v1/admin/sdk-usage",
    "admin-api GET /api/v1/admin/storage-usage",
    "admin-api GET /api/v1/admin/system/status",
    "admin-api GET /api/v1/admin/usage",
    "admin-api GET /api/v1/admin/usage/export",
    "admin-api GET /api/v1/admin/user-roles",
    "admin-api PATCH /api/v1/admin/environment-policy",
    "admin-api POST /api/v1/admin/bootstrap",
    "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/approve",
    "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/review",
    "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/revoke",
    "admin-api POST /api/v1/admin/rls/reconciliation-plans",
    "admin-api POST /api/v1/admin/rls/reconciliation-plans/{planUuid}/execute",
    "admin-api PUT /api/v1/admin/machine-access",
    "admin-api PUT /api/v1/admin/machine-access/clients/{clientId}",
  ],
};
