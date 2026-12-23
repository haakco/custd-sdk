import type { RowArea } from "./surface-conformance.test-helper.js";

const orgId = "org-1";
const envId = "env-1";
const fileId = "file-1";
const bucketId = "bucket-1";
const credentialId = "cred-1";
const projectId = "project-1";
const environmentId = "environment-1";
const organisationId = "organisation-1";
const secretId = "secret-1";
const bindingId = "binding-1";
const slug = "meridian";
const templateKey = "appointment_reminder";
const sourceKey = "appt-123";
const bytes = new Uint8Array([1, 2, 3]);

const binaryResponse = () =>
  new Response(bytes, { status: 200, headers: { "content-type": "application/octet-stream" } });
const noContent = () => new Response(null, { status: 204 });

export const wave2Rows: RowArea = {
  rows: [
    // --- Files & Buckets (21 ops) ---
    {
      id: "files-api POST /api/v1/files/organisations/{orgId}/files",
      params: { orgId },
      query: { profile: "document", filename: "intake.pdf", declaredContentType: "application/pdf" },
      call: (c) =>
        c.custd.files.uploadFile(orgId, bytes, {
          profile: "document",
          filename: "intake.pdf",
          declaredContentType: "application/pdf",
          idempotencyKey: "wm6:doc:1",
          contentSha256: "a".repeat(64),
        }),
    },
    {
      id: "files-api PUT /api/v1/files/organisations/{orgId}/files/{fileId}/content",
      params: { orgId, fileId },
      query: { filename: "intake-v2.pdf", declaredContentType: "application/pdf" },
      call: (c) =>
        c.custd.files.replaceFileContent(orgId, fileId, bytes, {
          filename: "intake-v2.pdf",
          declaredContentType: "application/pdf",
          contentSha256: "b".repeat(64),
        }),
    },
    {
      id: "files-api GET /api/v1/files/organisations/{orgId}/files",
      params: { orgId },
      query: { profile: "document", limit: "25", offset: "5" },
      call: (c) => c.custd.files.listFiles(orgId, { profile: "document", limit: 25, offset: 5 }),
    },
    {
      id: "files-api GET /api/v1/files/organisations/{orgId}/files/{fileId}",
      params: { orgId, fileId },
      call: (c) => c.custd.files.getFile(orgId, fileId),
    },
    {
      id: "files-api POST /api/v1/files/organisations/{orgId}/files/{fileId}/grants",
      params: { orgId, fileId },
      call: (c) => c.custd.files.createDownloadGrant(orgId, fileId, { disposition: "attachment", ttlSeconds: 300 }),
    },
    {
      id: "files-api GET /api/v1/files/downloads/{grantToken}",
      params: { grantToken: "grant-1" },
      query: { organisationId: orgId, environmentId: envId },
      response: binaryResponse,
      call: (c) => c.custd.files.downloadFile("grant-1", { organisationId: orgId, environmentId: envId }),
    },
    {
      id: "files-api DELETE /api/v1/files/organisations/{orgId}/files/{fileId}",
      params: { orgId, fileId },
      response: noContent,
      call: (c) => c.custd.files.deleteFile(orgId, fileId),
    },
    {
      id: "files-api GET /api/v1/files/organisations/{orgId}/usage",
      params: { orgId },
      call: (c) => c.custd.files.getFileUsage(orgId),
    },
    {
      id: "files-api PUT /api/v1/files/organisations/{orgId}/quota",
      params: { orgId },
      call: (c) => c.custd.files.setFileQuota(orgId, { maxBytes: 1024, maxFiles: 10 }),
    },
    {
      id: "files-api GET /api/v1/files/organisations/{orgId}/export",
      params: { orgId },
      response: binaryResponse,
      call: (c) => c.custd.files.exportOrganisationFiles(orgId),
    },
    {
      id: "files-api POST /api/v1/files/organisations/{orgId}/files/lookup-idempotency",
      params: { orgId },
      call: (c) => c.custd.files.lookupIdempotencyKeys(orgId, ["k1", "k2"]),
    },
    {
      id: "files-api POST /api/v1/files/environments/{envId}/buckets",
      params: { envId },
      call: (c) => c.custd.files.createBucket(envId, { name: "client-exports" }),
    },
    {
      id: "files-api GET /api/v1/files/environments/{envId}/buckets",
      params: { envId },
      call: (c) => c.custd.files.listBuckets(envId),
    },
    {
      id: "files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}",
      params: { envId, bucketId },
      call: (c) => c.custd.files.getBucket(envId, bucketId),
    },
    {
      id: "files-api DELETE /api/v1/files/environments/{envId}/buckets/{bucketId}",
      params: { envId, bucketId },
      response: noContent,
      call: (c) => c.custd.files.deleteBucket(envId, bucketId),
    },
    {
      id: "files-api PUT /api/v1/files/environments/{envId}/buckets/{bucketId}/versioning",
      params: { envId, bucketId },
      call: (c) => c.custd.files.updateBucketVersioning(envId, bucketId, { versioning: "enabled" }),
    },
    {
      id: "files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}/versions",
      params: { envId, bucketId },
      query: { prefix: "docs/", keyMarker: "k1", versionIdMarker: "v1", limit: "50" },
      call: (c) =>
        c.custd.files.listBucketVersions(envId, bucketId, {
          prefix: "docs/",
          keyMarker: "k1",
          versionIdMarker: "v1",
          limit: 50,
        }),
    },
    {
      id: "files-api POST /api/v1/files/environments/{envId}/buckets/{bucketId}/restore",
      params: { envId, bucketId },
      call: (c) => c.custd.files.restoreBucketObject(envId, bucketId, { key: "a/b", versionId: "v1", confirm: true }),
    },
    {
      id: "files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials",
      params: { envId, bucketId },
      call: (c) => c.custd.files.listBucketCredentials(envId, bucketId),
    },
    {
      id: "files-api POST /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials",
      params: { envId, bucketId },
      call: (c) => c.custd.files.issueBucketCredential(envId, bucketId),
    },
    {
      id: "files-api DELETE /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials/{credentialId}",
      params: { envId, bucketId, credentialId },
      response: noContent,
      call: (c) => c.custd.files.revokeBucketCredential(envId, bucketId, credentialId),
    },

    // --- App Notifications (11 ops) ---
    {
      id: "notification-api POST /v1/app-notifications/{slug}/templates",
      params: { slug },
      call: (c) =>
        c.custd.appNotifications.createAppNotificationTemplate(slug, {
          bodyTemplate: "example",
          channel: "example",
          declaredVariables: ["example"],
          htmlTemplate: "example",
          subjectTemplate: "example",
          templateKey: "example",
        }),
    },
    {
      id: "notification-api GET /v1/app-notifications/{slug}/templates",
      params: { slug },
      call: (c) => c.custd.appNotifications.listAppNotificationTemplates(slug),
    },
    {
      id: "notification-api GET /v1/app-notifications/{slug}/templates/{templateKey}",
      params: { slug, templateKey },
      query: { version: "1" },
      call: (c) => c.custd.appNotifications.getAppNotificationTemplate(slug, templateKey, 1),
    },
    {
      id: "notification-api GET /v1/app-notifications/{slug}/templates/{templateKey}/versions/{version}",
      params: { slug, templateKey, version: "2" },
      call: (c) => c.custd.appNotifications.getAppNotificationTemplateVersion(slug, templateKey, 2),
    },
    {
      id: "notification-api POST /v1/app-notifications/{slug}/preview",
      params: { slug },
      call: (c) =>
        c.custd.appNotifications.previewAppNotificationTemplate(slug, {
          templateKey: "example",
          variables: {},
          version: 1,
        }),
    },
    {
      id: "notification-api POST /v1/app-notifications/{slug}/templates/{templateKey}/preview",
      params: { slug, templateKey },
      call: (c) =>
        c.custd.appNotifications.previewAppNotificationTemplateByKey(slug, templateKey, {
          templateKey: "example",
          variables: {},
          version: 1,
        }),
    },
    {
      id: "notification-api GET /v1/app-notifications/{slug}/sms-provider",
      params: { slug },
      call: (c) => c.custd.appNotifications.getAppSmsProvider(slug),
    },
    {
      id: "notification-api PUT /v1/app-notifications/{slug}/sms-provider",
      params: { slug },
      call: (c) =>
        c.custd.appNotifications.upsertAppSmsProvider(slug, {
          apiBaseUrl: "example",
          dailyCap: 1,
          enabled: true,
          providerSlug: "example",
          rateLimitPerMinute: 1,
          rotateCallback: true,
          secretId: "example",
          senderId: "example",
        }),
    },
    {
      id: "notification-api POST /v1/app-notifications/{slug}/send",
      params: { slug },
      call: (c) =>
        c.custd.appNotifications.sendAppNotification(slug, {
          recipientEmail: "example",
          recipientPhone: "example",
          scheduledAt: "2026-11-20T06:00:00Z",
          sourceKey: "example",
          templateKey: "example",
          variables: {},
          version: 1,
        }),
    },
    {
      id: "notification-api POST /v1/app-notifications/{slug}/cancel",
      params: { slug },
      call: (c) => c.custd.appNotifications.cancelAppNotification(slug, { sourceKey }),
    },
    {
      id: "notification-api GET /v1/app-notifications/{slug}/deliveries/{sourceKey}",
      params: { slug, sourceKey },
      call: (c) => c.custd.appNotifications.getAppNotificationStatus(slug, sourceKey),
    },

    // --- Project Secrets (5 ops) ---
    {
      id: "project-secrets PUT /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{name}",
      params: { projectId, envId, name: "openai-vision" },
      query: { companyId: "company-1" },
      call: (c) =>
        c.custd.projectSecrets.putProjectSecret(
          projectId,
          envId,
          "openai-vision",
          { purpose: "Vision", value: "sk-test" },
          { companyId: "company-1" },
        ),
    },
    {
      id: "project-secrets GET /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets",
      params: { projectId, envId },
      query: { companyId: "company-1" },
      call: (c) => c.custd.projectSecrets.listProjectSecrets(projectId, envId, { companyId: "company-1" }),
    },
    {
      id: "project-secrets DELETE /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}",
      params: { projectId, envId, secretId },
      query: { companyId: "company-1" },
      call: (c) => c.custd.projectSecrets.deleteProjectSecret(projectId, envId, secretId, { companyId: "company-1" }),
    },
    {
      id: "project-secrets POST /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}/bindings",
      params: { projectId, envId, secretId },
      query: { companyId: "company-1" },
      call: (c) =>
        c.custd.projectSecrets.createProjectSecretBinding(
          projectId,
          envId,
          secretId,
          { consumerService: "processing-api", scopeRef: "scope-1" },
          { companyId: "company-1" },
        ),
    },
    {
      id: "project-secrets DELETE /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}/bindings/{bindingId}",
      params: { projectId, envId, secretId, bindingId },
      query: { companyId: "company-1" },
      call: (c) =>
        c.custd.projectSecrets.revokeProjectSecretBinding(projectId, envId, secretId, bindingId, {
          companyId: "company-1",
        }),
    },

    // --- App Processing (8 ops) ---
    {
      id: "processing-api POST /api/v1/app-processing/{slug}/jobs",
      params: { slug },
      call: (c) =>
        c.custd.admin.authProjects.createAppProcessingJob(slug, {
          fileId: "example",
          mode: "auto",
          modelKey: "example",
          organisationId: "example",
          pipelineVersion: "example",
          promptVersion: "example",
        }),
    },
    {
      id: "processing-api GET /api/v1/app-processing/{slug}/jobs",
      params: { slug },
      query: { organisationId: orgId, limit: "20", offset: "10" },
      call: (c) => c.custd.admin.authProjects.listAppProcessingJobs(slug, orgId, { limit: 20, offset: 10 }),
    },
    {
      id: "processing-api GET /api/v1/app-processing/{slug}/jobs/{jobId}",
      params: { slug, jobId: "job-1" },
      query: { organisationId: orgId },
      call: (c) => c.custd.admin.authProjects.getAppProcessingJob(slug, "job-1", orgId),
    },
    {
      id: "processing-api GET /api/v1/app-processing/{slug}/status",
      params: { slug },
      call: (c) => c.custd.admin.authProjects.getAppProcessingStatus(slug),
    },
    {
      id: "processing-api POST /api/v1/app-processing/{slug}/candidates/merge",
      params: { slug },
      call: (c) =>
        c.custd.admin.authProjects.mergeAppProcessingCandidates(slug, {
          descriptionCandidateId: "example",
          descriptionOverride: "example",
          organisationId: "example",
          sourceResultUuids: ["example"],
          textCandidateId: "example",
          textOverride: "example",
        }),
    },
    {
      id: "processing-api GET /api/v1/app-processing/{slug}/config",
      params: { slug },
      call: (c) => c.custd.admin.authProjects.getAppProcessingConfig(slug),
    },
    {
      id: "processing-api PUT /api/v1/app-processing/{slug}/config",
      params: { slug },
      call: (c) =>
        c.custd.admin.authProjects.updateAppProcessingConfig(slug, {
          categories: [{ label: "example", slug: "example" }],
          monthlyCapMicrosUsd: 1,
          preferredModel: "example",
          preferredProvider: "example",
          visionOptedIn: true,
        }),
    },
    {
      id: "processing-api GET /api/v1/app-processing/{slug}/usage",
      params: { slug },
      query: { month: "2026-12", organisationId: orgId },
      call: (c) => c.custd.admin.authProjects.getAppProcessingUsage(slug, { month: "2026-12", organisationId: orgId }),
    },

    // --- Auth Takeover (4 ops) ---
    {
      id: "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals/import",
      params: { projectId, environmentId },
      call: (c) => c.custd.admin.authProjects.importApplicationPrincipals(projectId, environmentId, { rows: [] }),
    },
    {
      id: "admin-api PATCH /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/organisations/{organisationId}",
      params: { projectId, environmentId, organisationId },
      call: (c) =>
        c.custd.admin.authProjects.updateAuthProjectOrganisation(projectId, environmentId, organisationId, {
          mfaRequired: true,
        }),
    },
    {
      id: "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/account-webhooks",
      params: { projectId, environmentId },
      call: (c) => c.custd.admin.authProjects.getAuthProjectAccountWebhook(projectId, environmentId),
    },
    {
      id: "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/account-webhooks",
      params: { projectId, environmentId },
      call: (c) =>
        c.custd.admin.authProjects.upsertAuthProjectAccountWebhook(projectId, environmentId, {
          endpointUrl: "https://app.example.com/webhooks/custd-account",
          enabled: true,
          eventTypes: ["principal.suspended"],
        }),
    },
  ],
  decoded: [],
};
