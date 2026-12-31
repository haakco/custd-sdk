import type { RowArea } from "./surface-conformance.test-helper.js";

const root = "/api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}";
const params = { companySlug: "acme", projectEnvironmentUuid: "env-1" };
const env = { companySlug: "acme", projectEnvironmentUuid: "env-1" };

export const appHostingRows: RowArea = {
  rows: [
    {
      id: `app-delivery PUT ${root}/declaration`,
      params,
      call: (c) =>
        c.custd.appHosting.declare(env, {
          server: {
            repositorySelectionUuid: "sel-1",
            runtime: "node",
            runCommand: ["node", "server.js"],
            healthPath: "/health",
            resources: { cpuRequestMillicores: 100, memoryRequestMib: 128 },
            port: 8080,
          },
        }),
    },
    {
      id: "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments",
      params: { companySlug: "acme" },
      call: (c) => c.custd.appHosting.list("acme"),
    },
    { id: `app-delivery GET ${root}/github`, params, call: (c) => c.custd.appHosting.gitHub(env) },
    {
      id: `app-delivery PUT ${root}/secrets/{name}`,
      params: { ...params, name: "API_KEY" },
      call: (c) => c.custd.appHosting.setSecret(env, "API_KEY", "value"),
    },
    {
      id: `app-delivery POST ${root}/server-credential`,
      params,
      call: (c) => c.custd.appHosting.giveServerCredential(env),
    },
    { id: `app-delivery GET ${root}/declaration`, params, call: (c) => c.custd.appHosting.declaration(env) },
    { id: `app-delivery GET ${root}/github/repository`, params, call: (c) => c.custd.appHosting.repository(env) },
    { id: `app-delivery POST ${root}/deploys`, params, call: (c) => c.custd.appHosting.deploy(env) },
    { id: `app-delivery DELETE ${root}`, params, call: (c) => c.custd.appHosting.remove(env, "env-1") },
    { id: `app-delivery GET ${root}/status`, params, call: (c) => c.custd.appHosting.status(env) },
    { id: `app-delivery GET ${root}/logs`, params, call: (c) => c.custd.appHosting.logs(env) },
    { id: `app-delivery GET ${root}/resources`, params, call: (c) => c.custd.appHosting.resources(env) },
    { id: `app-delivery POST ${root}/github/connect`, params, call: (c) => c.custd.appHosting.connectGitHub(env) },
    {
      id: `app-delivery POST ${root}/github/callback`,
      params,
      call: (c) => c.custd.appHosting.completeGitHub(env, { state: "s", code: "c", installationId: 7 }),
    },
    {
      id: `app-delivery POST ${root}/github/repository`,
      params,
      call: (c) => c.custd.appHosting.selectRepository(env, { installationId: 7, repositoryId: 9 }),
    },
    {
      id: "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environment-limit",
      params: { companySlug: "acme" },
      call: (c) => c.custd.appHosting.environmentLimit("acme"),
    },
    {
      id: "app-delivery PUT /api/v1/app-hosting/companies/{companySlug}/environment-limit",
      params: { companySlug: "acme" },
      call: (c) => c.custd.appHosting.setEnvironmentLimit("acme", { limit: 3 }),
    },
    {
      id: `app-delivery POST ${root}/database-exports`,
      params,
      call: (c) => c.custd.appHosting.requestDatabaseExport(env),
    },
    { id: `app-delivery GET ${root}/database-exports`, params, call: (c) => c.custd.appHosting.databaseExports(env) },
    {
      id: `app-delivery POST ${root}/database-exports/{exportId}/download`,
      params: { ...params, exportId: "exp-1" },
      call: (c) => c.custd.appHosting.downloadDatabaseExport(env, "exp-1"),
    },
    {
      id: `app-delivery POST ${root}/site-copies`,
      params,
      call: (c) => c.custd.appHosting.createSiteCopy(env, { expiresInMinutes: 60 }),
    },
    { id: `app-delivery GET ${root}/site-copies`, params, call: (c) => c.custd.appHosting.siteCopies(env) },
    {
      id: `app-delivery GET ${root}/site-copies/{siteCopyUuid}`,
      params: { ...params, siteCopyUuid: "copy-1" },
      call: (c) => c.custd.appHosting.siteCopy(env, "copy-1"),
    },
    {
      id: `app-delivery DELETE ${root}/site-copies/{siteCopyUuid}`,
      params: { ...params, siteCopyUuid: "copy-1" },
      call: (c) => c.custd.appHosting.deleteSiteCopy(env, "copy-1"),
    },
    {
      id: `app-delivery POST ${root}/site-copies/{siteCopyUuid}/access-credential`,
      params: { ...params, siteCopyUuid: "copy-1" },
      call: (c) => c.custd.appHosting.issueSiteCopyAccessCredential(env, "copy-1"),
    },
    {
      id: `app-delivery GET ${root}/site-copies/{siteCopyUuid}/captured-mail`,
      params: { ...params, siteCopyUuid: "copy-1" },
      call: (c) => c.custd.appHosting.siteCopyCapturedMail(env, "copy-1", { search: "reset", limit: 20 }),
    },
    {
      id: `app-delivery GET ${root}/site-copies/{siteCopyUuid}/captured-mail/{messageId}`,
      params: { ...params, siteCopyUuid: "copy-1", messageId: "msg-1" },
      call: (c) => c.custd.appHosting.siteCopyCapturedMailMessage(env, "copy-1", "msg-1"),
    },
    {
      id: `app-delivery POST ${root}/site-copies/{siteCopyUuid}/file-replacements`,
      params: { ...params, siteCopyUuid: "copy-1" },
      call: (c) =>
        c.custd.appHosting.replaceSiteCopyFiles(env, "copy-1", {
          files: [{ path: "wp-content/a.php", expectedSha256: "0123456789abcdef", contentBase64: "PD9waHA=" }],
        }),
    },
    {
      id: `app-delivery GET ${root}/site-copies/{siteCopyUuid}/file-replacements/{taskUuid}`,
      params: { ...params, siteCopyUuid: "copy-1", taskUuid: "task-1" },
      call: (c) => c.custd.appHosting.siteCopyFileReplacement(env, "copy-1", "task-1"),
    },
    {
      id: `app-delivery POST ${root}/site-copies/{siteCopyUuid}/imports`,
      params: { ...params, siteCopyUuid: "copy-1" },
      call: (c) => c.custd.appHosting.openSiteCopyImport(env, "copy-1", { files: [{ name: "site.zip", bytes: 1024 }] }),
    },
    {
      id: `app-delivery GET ${root}/site-copies/{siteCopyUuid}/imports/{importUuid}`,
      params: { ...params, siteCopyUuid: "copy-1", importUuid: "imp-1" },
      call: (c) => c.custd.appHosting.siteCopyImport(env, "copy-1", "imp-1"),
    },
    {
      id: `app-delivery DELETE ${root}/site-copies/{siteCopyUuid}/imports/{importUuid}`,
      params: { ...params, siteCopyUuid: "copy-1", importUuid: "imp-1" },
      call: (c) => c.custd.appHosting.discardSiteCopyImport(env, "copy-1", "imp-1"),
    },
    {
      id: `app-delivery POST ${root}/site-copies/{siteCopyUuid}/imports/{importUuid}/files`,
      params: { ...params, siteCopyUuid: "copy-1", importUuid: "imp-1" },
      call: (c) =>
        c.custd.appHosting.uploadSiteCopyImportFile(
          env,
          "copy-1",
          "imp-1",
          new Blob([new Uint8Array([80, 75])]),
          "site.zip",
        ),
    },
    {
      id: `app-delivery PUT ${root}/site-copies/{siteCopyUuid}/imports/{importUuid}/settings`,
      params: { ...params, siteCopyUuid: "copy-1", importUuid: "imp-1" },
      call: (c) =>
        c.custd.appHosting.updateSiteCopyImportSettings(env, "copy-1", "imp-1", {
          tablePrefix: "wp_",
          oldAddress: "https://old.example",
          checkOldLinks: true,
        }),
    },
    {
      id: `app-delivery POST ${root}/site-copies/{siteCopyUuid}/imports/{importUuid}/retry-staging`,
      params: { ...params, siteCopyUuid: "copy-1", importUuid: "imp-1" },
      call: (c) => c.custd.appHosting.retrySiteCopyImportStaging(env, "copy-1", "imp-1"),
    },
    {
      id: `app-delivery POST ${root}/site-copies/{siteCopyUuid}/imports/{importUuid}/confirm`,
      params: { ...params, siteCopyUuid: "copy-1", importUuid: "imp-1" },
      call: (c) => c.custd.appHosting.confirmSiteCopyImport(env, "copy-1", "imp-1", { phpVersion: "8.3" }),
    },
    {
      id: `app-delivery GET ${root}/site-copies/{siteCopyUuid}/recoveries/{recoveryUuid}`,
      params: { ...params, siteCopyUuid: "copy-1", recoveryUuid: "rec-1" },
      call: (c) => c.custd.appHosting.siteCopyRecovery(env, "copy-1", "rec-1"),
    },
    {
      id: `app-delivery POST ${root}/site-copies/{siteCopyUuid}/recoveries/{recoveryUuid}/cancel`,
      params: { ...params, siteCopyUuid: "copy-1", recoveryUuid: "rec-1" },
      call: (c) => c.custd.appHosting.cancelSiteCopyRecovery(env, "copy-1", "rec-1"),
    },
    {
      id: `app-delivery POST ${root}/site-copies/{siteCopyUuid}/recoveries/{recoveryUuid}/retry`,
      params: { ...params, siteCopyUuid: "copy-1", recoveryUuid: "rec-1" },
      call: (c) => c.custd.appHosting.retrySiteCopyRecovery(env, "copy-1", "rec-1"),
    },
    {
      id: `app-delivery POST ${root}/site-copies/{siteCopyUuid}/page-checks`,
      params: { ...params, siteCopyUuid: "copy-1" },
      call: (c) =>
        c.custd.appHosting.checkSiteCopyPages(env, "copy-1", {
          pages: ["home", "checkout"],
          checkoutPath: "/checkout",
        }),
    },
    {
      id: `app-delivery GET ${root}/site-copies/{siteCopyUuid}/page-checks/{taskUuid}`,
      params: { ...params, siteCopyUuid: "copy-1", taskUuid: "task-1" },
      call: (c) => c.custd.appHosting.siteCopyPageCheck(env, "copy-1", "task-1"),
    },
    { id: `app-delivery GET ${root}/domains`, params, call: (c) => c.custd.appHosting.domains(env) },
    {
      id: `app-delivery POST ${root}/domains`,
      params,
      call: (c) => c.custd.appHosting.addDomain(env, { hostname: "app.example.com", target: "pages" }),
    },
    {
      id: `app-delivery POST ${root}/domains/{domainId}/check`,
      params: { ...params, domainId: "dom-1" },
      call: (c) => c.custd.appHosting.checkDomain(env, "dom-1"),
    },
    {
      id: `app-delivery POST ${root}/domains/{domainId}/main`,
      params: { ...params, domainId: "dom-1" },
      call: (c) => c.custd.appHosting.makeDomainMain(env, "dom-1"),
    },
    {
      id: `app-delivery DELETE ${root}/domains/{domainId}`,
      params: { ...params, domainId: "dom-1" },
      call: (c) => c.custd.appHosting.removeDomain(env, "dom-1"),
    },
    {
      id: `app-delivery GET ${root}/log-history`,
      params,
      query: { start: "2026-12-08T10:00:00Z", end: "2026-12-08T11:00:00Z", limit: "50" },
      call: (c) =>
        c.custd.appHosting.getAppHostingLogHistory(env, {
          start: "2026-12-08T10:00:00Z",
          end: "2026-12-08T11:00:00Z",
          limit: 50,
        }),
    },
    {
      id: `app-delivery GET ${root}/usage`,
      params,
      query: { range: "24h" },
      call: (c) => c.custd.appHosting.usage(env, "24h"),
    },
    {
      id: `app-delivery GET ${root}/usage/live`,
      params,
      query: { speed: "fastest" },
      call: (c) => c.custd.appHosting.usageLive(env, "fastest"),
    },
    {
      id: `app-delivery POST ${root}/database-restores`,
      params,
      call: (c) => c.custd.appHosting.requestAppHostingDatabaseRestore(env, { exportId: "exp-1", confirm: true }),
    },
    {
      id: `app-delivery GET ${root}/database-restores/{restoreId}`,
      params: { ...params, restoreId: "res-1" },
      call: (c) => c.custd.appHosting.getAppHostingDatabaseRestore(env, "res-1"),
    },
    {
      id: `app-delivery GET ${root}/schedules`,
      params,
      call: (c) => c.custd.appHosting.listAppHostingSchedules(env),
    },
    {
      id: `app-delivery GET ${root}/schedules/runs/{runName}/log`,
      params: { ...params, runName: "run-1" },
      call: (c) => c.custd.appHosting.getAppHostingScheduleRunLog(env, "run-1"),
    },
    {
      id: `app-delivery POST ${root}/schedules/{key}/pause`,
      params: { ...params, key: "cleanup" },
      call: (c) => c.custd.appHosting.pauseAppHostingSchedule(env, "cleanup"),
    },
    {
      id: `app-delivery POST ${root}/schedules/{key}/resume`,
      params: { ...params, key: "cleanup" },
      call: (c) => c.custd.appHosting.resumeAppHostingSchedule(env, "cleanup"),
    },
    {
      id: `app-delivery POST ${root}/schedules/{key}/run`,
      params: { ...params, key: "cleanup" },
      call: (c) => c.custd.appHosting.runAppHostingScheduleNow(env, "cleanup"),
    },
    {
      id: `app-delivery GET ${root}/bucket/versions`,
      params,
      query: { prefix: "uploads/", keyMarker: "uploads/a", versionIdMarker: "v0", limit: "25" },
      call: (c) =>
        c.custd.appHosting.listAppHostingBucketVersions(env, {
          prefix: "uploads/",
          keyMarker: "uploads/a",
          versionIdMarker: "v0",
          limit: 25,
        }),
    },
    {
      id: `app-delivery POST ${root}/bucket/restore`,
      params,
      call: (c) =>
        c.custd.appHosting.restoreAppHostingBucketObject(env, {
          key: "uploads/a",
          versionId: "v1",
          confirm: true,
        }),
    },
    {
      id: `app-delivery GET ${root}/database-backup-sources`,
      params,
      call: (c) => c.custd.appHosting.listAppHostingDatabaseBackupSources(env),
    },
    {
      id: `app-delivery POST ${root}/database-backup-sources/refresh`,
      params,
      call: (c) => c.custd.appHosting.refreshAppHostingDatabaseBackupSources(env),
    },
    {
      id: `app-delivery GET ${root}/org-databases`,
      params,
      call: (c) => c.custd.appHosting.listAppHostingOrgDatabases(env),
    },
    {
      id: `app-delivery POST ${root}/org-databases`,
      params,
      call: (c) => c.custd.appHosting.ensureAppHostingOrgDatabase(env, "org-1"),
    },
    {
      id: `app-delivery GET ${root}/org-databases/{organisationUuid}`,
      params: { ...params, organisationUuid: "org-1" },
      call: (c) => c.custd.appHosting.getAppHostingOrgDatabase(env, "org-1"),
    },
    {
      id: `app-delivery POST ${root}/org-databases/{organisationUuid}/restore`,
      params: { ...params, organisationUuid: "org-1" },
      call: (c) => c.custd.appHosting.restoreAppHostingOrgDatabase(env, "org-1", { confirm: true }),
    },
    {
      id: `app-delivery POST ${root}/org-databases/{organisationUuid}/retire`,
      params: { ...params, organisationUuid: "org-1" },
      call: (c) => c.custd.appHosting.retireAppHostingOrgDatabase(env, "org-1", { confirm: true }),
    },
    {
      id: `app-delivery POST ${root}/org-databases/migrate`,
      params,
      call: (c) => c.custd.appHosting.startAppHostingOrgDatabaseFleetMigration(env, "1.2.0"),
    },
    {
      id: `app-delivery GET ${root}/org-databases/migrations/{migrationUuid}`,
      params: { ...params, migrationUuid: "migration-1" },
      call: (c) => c.custd.appHosting.getAppHostingOrgDatabaseFleetMigration(env, "migration-1"),
    },
    {
      id: `app-delivery POST ${root}/org-databases/migrations/{migrationUuid}/retry`,
      params: { ...params, migrationUuid: "migration-1" },
      call: (c) => c.custd.appHosting.retryAppHostingOrgDatabaseFleetMigration(env, "migration-1"),
    },
    {
      id: `app-delivery GET ${root}/private-access`,
      params,
      call: (c) => c.custd.appHosting.getAppHostingPrivateAccess(env, { include_tls: "false" }),
    },
    {
      id: `app-delivery POST ${root}/private-access/reconcile`,
      params,
      call: (c) => c.custd.appHosting.reconcileAppHostingPrivateAccess(env),
    },
    {
      id: `app-delivery GET ${root}/private-access/devices`,
      params,
      query: { externalOwnerId: "owner-1" },
      call: (c) => c.custd.appHosting.listAppHostingPrivateAccessDevices(env, "owner-1"),
    },
    {
      id: `app-delivery POST ${root}/private-access/devices`,
      params,
      call: (c) =>
        c.custd.appHosting.enrollAppHostingPrivateAccessDevice(env, {
          label: "MacBook Pro",
          publicKey: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        }),
    },
    {
      id: `app-delivery DELETE ${root}/private-access/devices/{deviceUuid}`,
      params: { ...params, deviceUuid: "dev-1" },
      call: (c) => c.custd.appHosting.revokeAppHostingPrivateAccessDevice(env, "dev-1"),
    },
    {
      id: `app-delivery POST ${root}/private-access/devices/revoke-owner`,
      params,
      call: (c) =>
        c.custd.appHosting.revokeAppHostingPrivateAccessOwnerDevices(env, {
          externalOwnerId: "owner-1",
        }),
    },
    {
      id: `app-delivery GET ${root}/private-access/targets`,
      params,
      call: (c) => c.custd.appHosting.listAppHostingPrivateAccessTargets(env),
    },
    {
      id: `app-delivery POST ${root}/private-access/targets`,
      params,
      call: (c) =>
        c.custd.appHosting.createAppHostingPrivateAccessTarget(env, {
          kind: "database",
          accessMode: "read-only",
          databaseUuid: "db-1",
          hostname: "internal.example.com",
          port: 5432,
          portName: "pg",
          protocol: "tcp",
          workloadUuid: "wl-1",
        }),
    },
    {
      id: `app-delivery DELETE ${root}/private-access/targets/{targetUuid}`,
      params: { ...params, targetUuid: "tgt-1" },
      call: (c) => c.custd.appHosting.deleteAppHostingPrivateAccessTarget(env, "tgt-1"),
    },
    {
      id: `app-delivery GET ${root}/private-access/grants`,
      params,
      call: (c) => c.custd.appHosting.listAppHostingPrivateAccessGrants(env),
    },
    {
      id: `app-delivery POST ${root}/private-access/grants`,
      params,
      call: (c) =>
        c.custd.appHosting.createAppHostingPrivateAccessGrant(env, {
          deviceUuid: "dev-1",
          scope: "target",
          targetUuid: "tgt-1",
          expiresAt: "2026-12-31T23:59:59Z",
        }),
    },
    {
      id: `app-delivery DELETE ${root}/private-access/grants/{grantUuid}`,
      params: { ...params, grantUuid: "gnt-1" },
      call: (c) => c.custd.appHosting.deleteAppHostingPrivateAccessGrant(env, "gnt-1"),
    },
    {
      id: `app-delivery GET ${root}/private-access/connectors`,
      params,
      call: (c) => c.custd.appHosting.listAppHostingPrivateAccessConnectors(env),
    },
    {
      id: `app-delivery POST ${root}/private-access/connectors`,
      params,
      call: (c) =>
        c.custd.appHosting.createAppHostingPrivateAccessConnector(env, {
          label: "HQ Connector",
          publicKey: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        }),
    },
    {
      id: `app-delivery DELETE ${root}/private-access/connectors/{connectorUuid}`,
      params: { ...params, connectorUuid: "conn-1" },
      call: (c) => c.custd.appHosting.deleteAppHostingPrivateAccessConnector(env, "conn-1"),
    },
    {
      id: `app-delivery GET ${root}/private-access/connector-targets`,
      params,
      call: (c) => c.custd.appHosting.listAppHostingPrivateAccessConnectorTargets(env),
    },
    {
      id: `app-delivery POST ${root}/private-access/connector-targets`,
      params,
      call: (c) =>
        c.custd.appHosting.createAppHostingPrivateAccessConnectorTarget(env, {
          connectorUuid: "conn-1",
          label: "ERP DB",
          protocol: "tcp",
          remoteHost: "10.0.1.10",
          remotePort: 5432,
          workloadUuid: "wl-1",
        }),
    },
    {
      id: `app-delivery DELETE ${root}/private-access/connector-targets/{connectorTargetUuid}`,
      params: { ...params, connectorTargetUuid: "ctgt-1" },
      call: (c) => c.custd.appHosting.deleteAppHostingPrivateAccessConnectorTarget(env, "ctgt-1"),
    },
    {
      id: `app-delivery PATCH ${root}/private-access/targets/{targetUuid}`,
      params: { ...params, targetUuid: "tgt-1" },
      call: (c) =>
        c.custd.appHosting.updateAppHostingPrivateAccessTargetMode(env, "tgt-1", {
          accessMode: "request_only",
          dryRun: true,
        }),
    },
    {
      id: `app-delivery GET ${root}/private-access/requests`,
      params,
      query: { status: "pending" },
      call: (c) => c.custd.appHosting.listAppHostingPrivateAccessRequests(env, "pending"),
    },
    {
      id: `app-delivery POST ${root}/private-access/requests`,
      params,
      call: (c) =>
        c.custd.appHosting.createAppHostingPrivateAccessRequest(env, {
          deviceUuid: "dev-1",
          requestedDurationMinutes: 60,
          reason: "Investigate prod incident",
          scope: "target",
          targetUuid: "tgt-1",
        }),
    },
    {
      id: `app-delivery POST ${root}/private-access/requests/{requestUuid}/approve`,
      params: { ...params, requestUuid: "req-1" },
      call: (c) =>
        c.custd.appHosting.approveAppHostingPrivateAccessRequest(env, "req-1", {
          approvedDurationMinutes: 30,
          decisionNote: "Approved for incident triage",
        }),
    },
    {
      id: `app-delivery POST ${root}/private-access/requests/{requestUuid}/deny`,
      params: { ...params, requestUuid: "req-1" },
      call: (c) =>
        c.custd.appHosting.denyAppHostingPrivateAccessRequest(env, "req-1", {
          decisionNote: "Use staging instead",
        }),
    },
    {
      id: `app-delivery POST ${root}/private-access/requests/{requestUuid}/cancel`,
      params: { ...params, requestUuid: "req-1" },
      call: (c) =>
        c.custd.appHosting.cancelAppHostingPrivateAccessRequest(env, "req-1", {
          decisionNote: "No longer needed",
        }),
    },
    {
      id: `app-delivery GET ${root}/private-access/current-access`,
      params,
      call: (c) => c.custd.appHosting.getAppHostingPrivateAccessCurrentAccess(env),
    },
    {
      id: `app-delivery GET ${root}/private-access/current-access/export`,
      params,
      query: { format: "json" },
      call: (c) => c.custd.appHosting.exportAppHostingPrivateAccessCurrentAccess(env),
    },
    {
      id: `app-delivery GET ${root}/private-access/history`,
      params,
      query: { since: "2026-12-01T00:00:00Z", until: "2026-12-31T23:59:59Z", limit: "50" },
      call: (c) =>
        c.custd.appHosting.getAppHostingPrivateAccessHistory(env, {
          since: "2026-12-01T00:00:00Z",
          until: "2026-12-31T23:59:59Z",
          limit: 50,
        }),
    },
    {
      id: `app-delivery GET ${root}/private-access/history/export`,
      params,
      query: { format: "json", since: "2026-12-01T00:00:00Z", until: "2026-12-31T23:59:59Z" },
      call: (c) =>
        c.custd.appHosting.exportAppHostingPrivateAccessHistory(env, {
          since: "2026-12-01T00:00:00Z",
          until: "2026-12-31T23:59:59Z",
        }),
    },
  ],
  decoded: [],
};
