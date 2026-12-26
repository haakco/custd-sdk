import type { RowArea } from "./surface-conformance.test-helper.js";

const env = { environmentId: "env-1" };
const org = { environmentId: "env-1", organisationId: "org-1" };

export const steps2To6Rows: RowArea = {
  rows: [
    {
      id: "admin-api DELETE /api/v1/admin/environments/{environmentId}/feature-flags/{flagKey}",
      params: { ...env, flagKey: "dark_mode" },
      call: (c) => c.custd.admin.authProjects.deleteEnvironmentFeatureFlag("env-1", "dark_mode"),
    },
    {
      id: "admin-api DELETE /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/api-keys/{keyId}",
      params: { ...org, keyId: "key-1" },
      call: (c) => c.custd.admin.authProjects.revokeEnvironmentOrgApiKey("env-1", "org-1", "key-1", "user-1"),
    },
    {
      id: "admin-api DELETE /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/invitations/{invitationId}",
      params: { ...org, invitationId: "inv-1" },
      call: (c) => c.custd.admin.authProjects.revokeEnvironmentOrgInvitation("env-1", "org-1", "inv-1", "user-1"),
    },
    {
      id: "admin-api DELETE /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/members/{membershipId}",
      params: { ...org, membershipId: "mem-1" },
      call: (c) => c.custd.admin.authProjects.removeEnvironmentOrgMember("env-1", "org-1", "mem-1", "user-1"),
    },
    {
      id: "admin-api DELETE /api/v1/admin/environments/{environmentId}/plans/{planKey}",
      params: { ...env, planKey: "pro" },
      call: (c) => c.custd.admin.authProjects.deleteEnvironmentPlan("env-1", "pro"),
    },
    {
      id: "admin-api GET /api/v1/admin/environments/{environmentId}/feature-flags",
      params: env,
      call: (c) => c.custd.admin.authProjects.listEnvironmentFeatureFlags("env-1"),
    },
    {
      id: "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/api-keys",
      params: org,
      call: (c) => c.custd.admin.authProjects.listEnvironmentOrgApiKeys("env-1", "org-1"),
    },
    {
      id: "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/audit-events",
      params: org,
      call: (c) =>
        c.custd.admin.authProjects.listEnvironmentOrgAuditEvents("env-1", "org-1", {
          actorSubject: "user-1",
          action: "item.create",
          resourceType: "item",
          limit: 20,
        }),
    },
    {
      id: "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/feature-flags",
      params: org,
      call: (c) => c.custd.admin.authProjects.listEnvironmentOrgFeatureFlags("env-1", "org-1"),
    },
    {
      id: "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/members",
      params: org,
      call: (c) => c.custd.admin.authProjects.listEnvironmentOrgMembers("env-1", "org-1"),
    },
    {
      id: "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/plan",
      params: org,
      call: (c) => c.custd.admin.authProjects.getEnvironmentOrgPlan("env-1", "org-1"),
    },
    {
      id: "admin-api GET /api/v1/admin/environments/{environmentId}/plans",
      params: env,
      call: (c) => c.custd.admin.authProjects.listEnvironmentPlans("env-1"),
    },
    {
      id: "admin-api GET /api/v1/admin/environments/{environmentId}/principals/{subject}/organisations",
      params: { ...env, subject: "user-1" },
      call: (c) => c.custd.admin.authProjects.listEnvironmentPrincipalOrganisations("env-1", "user-1"),
    },
    {
      id: "admin-api POST /api/v1/admin/environments/{environmentId}/api-keys/verify",
      params: env,
      call: (c) => c.custd.admin.authProjects.verifyEnvironmentApiKey("env-1", { key: "ck_live_0123456789abcdef" }),
    },
    {
      id: "admin-api POST /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/api-keys",
      params: org,
      call: (c) =>
        c.custd.admin.authProjects.createEnvironmentOrgApiKey("env-1", "org-1", { name: "CI", scopes: ["read"] }),
    },
    {
      id: "admin-api POST /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/entitlements/check",
      params: org,
      call: (c) => c.custd.admin.authProjects.checkEnvironmentOrgEntitlement("env-1", "org-1", { feature: "sso" }),
    },
    {
      id: "admin-api POST /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/invitations",
      params: org,
      call: (c) =>
        c.custd.admin.authProjects.createEnvironmentOrgInvitation("env-1", "org-1", {
          email: "a@example.com",
          role: "member",
        }),
    },
    {
      id: "admin-api PUT /api/v1/admin/environments/{environmentId}/feature-flags/{flagKey}",
      params: { ...env, flagKey: "dark_mode" },
      call: (c) =>
        c.custd.admin.authProjects.upsertEnvironmentFeatureFlag("env-1", "dark_mode", { description: "Dark mode" }),
    },
    {
      id: "admin-api PUT /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/members/{membershipId}/roles",
      params: { ...org, membershipId: "mem-1" },
      call: (c) =>
        c.custd.admin.authProjects.updateEnvironmentOrgMemberRoles("env-1", "org-1", "mem-1", { role: "admin" }),
    },
    {
      id: "admin-api PUT /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/plan",
      params: org,
      call: (c) => c.custd.admin.authProjects.upsertEnvironmentOrgPlan("env-1", "org-1", { planKey: "pro" }),
    },
    {
      id: "admin-api PUT /api/v1/admin/environments/{environmentId}/plans/{planKey}",
      params: { ...env, planKey: "pro" },
      call: (c) => c.custd.admin.authProjects.upsertEnvironmentPlan("env-1", "pro", { name: "Pro" }),
    },
    {
      id: "notification-api DELETE /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/{webhookId}",
      params: { ...org, webhookId: "wh-1" },
      call: (c) => c.custd.appNotifications.deleteCustomerWebhook("env-1", "org-1", "wh-1"),
    },
    {
      id: "notification-api GET /v1/notifications/environments/{environmentId}/inbox/{recipientSubject}",
      params: { ...env, recipientSubject: "user-1" },
      call: (c) =>
        c.custd.appNotifications.listRecipientInbox("env-1", "user-1", {
          organisationId: "org-1",
          unreadOnly: true,
          limit: 25,
        }),
    },
    {
      id: "notification-api GET /v1/notifications/environments/{environmentId}/jobs",
      params: env,
      call: (c) =>
        c.custd.appNotifications.listDurableJobs("env-1", {
          status: "queued",
          organisationId: "org-1",
          jobKey: "sync",
          limit: 20,
        }),
    },
    {
      id: "notification-api GET /v1/notifications/environments/{environmentId}/jobs/{jobId}",
      params: { ...env, jobId: "job-1" },
      call: (c) => c.custd.appNotifications.getDurableJob("env-1", "job-1"),
    },
    {
      id: "notification-api GET /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks",
      params: org,
      call: (c) => c.custd.appNotifications.listCustomerWebhooks("env-1", "org-1"),
    },
    {
      id: "notification-api GET /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/{webhookId}/deliveries",
      params: { ...org, webhookId: "wh-1" },
      call: (c) => c.custd.appNotifications.listCustomerWebhookDeliveries("env-1", "org-1", "wh-1", 20),
    },
    {
      id: "notification-api GET /v1/notifications/environments/{environmentId}/preferences/{recipientSubject}",
      params: { ...env, recipientSubject: "user-1" },
      call: (c) => c.custd.appNotifications.getNotificationPreferences("env-1", "user-1"),
    },
    {
      id: "notification-api PATCH /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/{webhookId}",
      params: { ...org, webhookId: "wh-1" },
      call: (c) =>
        c.custd.appNotifications.updateCustomerWebhook("env-1", "org-1", "wh-1", { url: "https://example.com/hook" }),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/inbox/{recipientSubject}/read-all",
      params: { ...env, recipientSubject: "user-1" },
      call: (c) =>
        c.custd.appNotifications.markAllInboxNotificationsRead("env-1", "user-1", { organisationId: "org-1" }, "org-1"),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/inbox/{recipientSubject}/{notificationId}/read",
      params: { ...env, recipientSubject: "user-1", notificationId: "n-1" },
      call: (c) => c.custd.appNotifications.markInboxNotificationRead("env-1", "user-1", "n-1"),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/jobs",
      params: env,
      call: (c) =>
        c.custd.appNotifications.enqueueDurableJob("env-1", {
          jobKey: "sync",
          targetUrl: "https://example.com/jobs/sync",
        }),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/jobs/{jobId}/cancel",
      params: { ...env, jobId: "job-1" },
      call: (c) => c.custd.appNotifications.cancelDurableJob("env-1", "job-1"),
    },
    {
      id: "notification-api GET /v1/notifications/environments/{environmentId}/jobs/signing-secret",
      params: env,
      call: (c) => c.custd.appNotifications.getDurableJobSigningSecret("env-1"),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/jobs/signing-secret/rotate",
      params: env,
      call: (c) => c.custd.appNotifications.rotateDurableJobSigningSecret("env-1"),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/jobs/{jobId}/retry",
      params: { ...env, jobId: "job-1" },
      call: (c) => c.custd.appNotifications.retryDurableJob("env-1", "job-1"),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/notify",
      params: env,
      call: (c) =>
        c.custd.appNotifications.notifyRecipient("env-1", {
          sourceKey: "src-1",
          recipientSubject: "user-1",
          eventKey: "welcome",
          title: "Hi",
          body: "Welcome",
        }),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks",
      params: org,
      call: (c) =>
        c.custd.appNotifications.createCustomerWebhook("env-1", "org-1", {
          url: "https://example.com/hook",
          events: ["order.created"],
        }),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/deliveries/{deliveryId}/replay",
      params: { ...org, deliveryId: "del-1" },
      call: (c) => c.custd.appNotifications.replayCustomerWebhookDelivery("env-1", "org-1", "del-1"),
    },
    {
      id: "notification-api POST /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/emit",
      params: org,
      call: (c) =>
        c.custd.appNotifications.emitCustomerWebhookEvent("env-1", "org-1", {
          eventType: "order.created",
          payload: { id: "1" },
        }),
    },
    {
      id: "notification-api PUT /v1/notifications/environments/{environmentId}/preferences/{recipientSubject}",
      params: { ...env, recipientSubject: "user-1" },
      call: (c) =>
        c.custd.appNotifications.updateNotificationPreferences("env-1", "user-1", {
          quietHoursEnabled: false,
          timezone: "UTC",
        }),
    },
    {
      id: "processing-api DELETE /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/search/documents/{docId}",
      params: { ...org, docId: "doc-1" },
      call: (c) => c.custd.admin.authProjects.deleteProcessingSearchDocument("env-1", "org-1", "doc-1"),
    },
    {
      id: "processing-api GET /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}",
      params: { ...org, importId: "imp-1" },
      call: (c) =>
        c.custd.admin.authProjects.getProcessingCsvImport("env-1", "org-1", "imp-1", {
          limit: 25,
          offset: 1,
          onlyErrors: true,
        }),
    },
    {
      id: "processing-api GET /api/v1/processing/environments/{environmentId}/pdf/templates",
      params: env,
      call: (c) => c.custd.admin.authProjects.listProcessingPdfTemplates("env-1", "invoice"),
    },
    {
      id: "processing-api PATCH /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}/rows",
      params: { ...org, importId: "imp-1" },
      call: (c) =>
        c.custd.admin.authProjects.patchProcessingCsvImportRows("env-1", "org-1", "imp-1", {
          rows: [{ rowNumber: 1, values: { email: "a@example.com" } }],
        }),
    },
    {
      id: "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/exports/csv",
      params: org,
      call: (c) =>
        c.custd.admin.authProjects.exportProcessingCsv("env-1", "org-1", {
          columns: ["name"],
          rows: [{ name: "Ada" }],
          neutralizeFormulas: true,
        }),
    },
    {
      id: "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports",
      params: org,
      call: (c) =>
        c.custd.admin.authProjects.createProcessingCsvImport("env-1", "org-1", {
          filename: "contacts.csv",
          csvContent: "email\na@example.com\n",
        }),
    },
    {
      id: "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}/commit",
      params: { ...org, importId: "imp-1" },
      call: (c) => c.custd.admin.authProjects.commitProcessingCsvImport("env-1", "org-1", "imp-1", {}),
    },
    {
      id: "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}/undo",
      params: { ...org, importId: "imp-1" },
      call: (c) => c.custd.admin.authProjects.undoProcessingCsvImport("env-1", "org-1", "imp-1"),
    },
    {
      id: "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/search/query",
      params: org,
      call: (c) => c.custd.admin.authProjects.queryProcessingSearch("env-1", "org-1", { query: "invoice" }),
    },
    {
      id: "processing-api POST /api/v1/processing/environments/{environmentId}/pdf/render",
      params: env,
      call: (c) => c.custd.admin.authProjects.renderProcessingPdf("env-1", { templateKey: "invoice" }),
    },
    {
      id: "processing-api POST /api/v1/processing/environments/{environmentId}/pdf/templates",
      params: env,
      call: (c) =>
        c.custd.admin.authProjects.publishProcessingPdfTemplate("env-1", {
          templateKey: "invoice",
          name: "Invoice",
          htmlTemplate: "<h1>Hi</h1>",
        }),
    },
    {
      id: "processing-api PUT /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}/mapping",
      params: { ...org, importId: "imp-1" },
      call: (c) =>
        c.custd.admin.authProjects.updateProcessingCsvImportMapping("env-1", "org-1", "imp-1", {
          mapping: { col: "email" },
        }),
    },
    {
      id: "processing-api PUT /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/search/documents",
      params: org,
      call: (c) =>
        c.custd.admin.authProjects.indexProcessingSearchDocuments("env-1", "org-1", {
          documents: [
            {
              docId: "doc-1",
              entityType: "invoice",
              title: "Inv",
              body: "Total",
              requiredPermissions: [],
            },
          ],
        }),
    },
  ],
  decoded: [],
};
