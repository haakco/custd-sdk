import type { RowArea } from "./surface-conformance.test-helper";

const acme = { companySlug: "acme" };
const selection = { revision: "revision-1", values: {} };

export const notifyRows: RowArea = {
  rows: [
    {
      id: "admin-api DELETE /api/v1/admin/email-relay/{tenantSlug}",
      params: { tenantSlug: "acme" },
      call: (c) => c.custd.admin.emailRelay.delete("acme"),
      response: () => new Response(null, { status: 204 }),
    },
    {
      id: "admin-api GET /api/v1/admin/email-relay/{tenantSlug}",
      params: { tenantSlug: "acme" },
      call: (c) => c.custd.admin.emailRelay.get("acme"),
    },
    {
      id: "admin-api PUT /api/v1/admin/email-relay/{tenantSlug}",
      params: { tenantSlug: "acme" },
      call: (c) =>
        c.custd.admin.emailRelay.put("acme", {
          enabled: true,
          fromAddress: "example",
          fromDisplayName: "example",
          host: "example",
          password: "example",
          port: 1,
          tlsMode: "starttls",
          username: "example",
        }),
    },
    {
      id: "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-drafts/preview",
      params: { slug: "data-space-1" },
      call: (c) =>
        c.custd.provisioning.dataSpaces.previewOwnedCampaignEmailDraft("data-space-1", {
          ownerSubject: "actor-1",
          source: {
            sourceFormat: "mjml",
            markup: "<mjml/>",
            subject: "Subject",
            previewText: "Preview",
            text: "Text",
            variables: {},
          },
          values: {},
        }),
    },
    {
      id: "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-revisions",
      params: { slug: "data-space-1" },
      call: (c) =>
        c.custd.provisioning.dataSpaces.publishOwnedCampaignEmailRevision("data-space-1", {
          artifactJson: "x",
          ownerSubject: "actor-1",
          revision: "a".repeat(64),
        }),
    },
    {
      id: "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-revisions/{revision}/preview",
      params: { slug: "data-space-1", revision: "a".repeat(64) },
      call: (c) =>
        c.custd.provisioning.dataSpaces.previewOwnedCampaignEmailRevision("data-space-1", "a".repeat(64), {
          ownerSubject: "actor-1",
          slots: {},
        }),
    },
    {
      id: "admin-api POST /api/v1/admin/email-relay/{tenantSlug}/test-send",
      params: { tenantSlug: "acme" },
      call: (c) => c.custd.admin.emailRelay.testSend("acme", { recipient: "ops@example.com", campaign: selection }),
    },
    {
      id: "admin-api GET /api/v1/admin/notification-webhooks",
      query: acme,
      call: (c) => c.custd.admin.webhooks.list("acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/notification-webhooks",
      call: (c) =>
        c.custd.admin.webhooks.create({
          companySlug: "acme",
          name: "Ops",
          endpoint: "https://example.com",
          enabled: true,
        }),
    },
    {
      id: "admin-api PATCH /api/v1/admin/notification-webhooks/{uuid}",
      params: { uuid: "uuid-1" },
      query: acme,
      call: (c) => c.custd.admin.webhooks.setEnabled("uuid-1", false, "acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/notification-webhooks/{uuid}/rotate-secret",
      params: { uuid: "uuid-1" },
      query: acme,
      call: (c) => c.custd.admin.webhooks.rotateSecret("uuid-1", "acme"),
    },
    {
      id: "admin-api DELETE /api/v1/admin/notification-webhooks/{uuid}",
      params: { uuid: "uuid-1" },
      query: acme,
      call: (c) => c.custd.admin.webhooks.delete("uuid-1", "acme"),
      response: () => new Response(null, { status: 204 }),
    },
    {
      id: "admin-api GET /api/v1/admin/notification-deliveries/{uuid}",
      params: { uuid: "uuid-1" },
      query: acme,
      call: (c) => c.custd.admin.webhooks.getDelivery("uuid-1", "acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/notification-deliveries/{uuid}/replay",
      params: { uuid: "uuid-1" },
      query: acme,
      call: (c) => c.custd.admin.webhooks.replay("uuid-1", { reason: "provider outage" }, "acme"),
      response: () => new Response(null, { status: 204 }),
    },
    {
      id: "admin-api GET /api/v1/notification-destinations/members",
      query: acme,
      call: (c) => c.custd.admin.notificationDestinations.members("acme"),
    },
    {
      id: "admin-api GET /api/v1/notification-destinations/{eventSlug}",
      params: { eventSlug: "error_issue_alert" },
      query: acme,
      call: (c) => c.custd.admin.notificationDestinations.get("error_issue_alert", "acme"),
    },
    {
      id: "admin-api PUT /api/v1/notification-destinations/{eventSlug}",
      params: { eventSlug: "site_incident" },
      query: acme,
      call: (c) =>
        c.custd.admin.notificationDestinations.put("site_incident", { channel: "slack", enabled: true }, "acme"),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/export",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.exportContactsCSV("acme", "cursor"),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/segments",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.listAudienceSegments("acme"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/import",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.importContactsCSV("acme", new TextEncoder().encode("email\n")),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/segments",
      params: { companySlug: "acme" },
      call: (c) =>
        c.custd.admin.campaignEmail.createAudienceSegment("acme", {
          name: "Subscribers",
          audienceListId: "0193dcde-33e0-710a-a507-55fc9a4c142b",
          predicates: [],
        }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/journeys/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.listJourneys("acme"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/journeys/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) =>
        c.custd.admin.campaignEmail.createJourney("acme", {
          definition: { entry: { kind: "signup" }, steps: [{ id: "example", kind: "send" }] },
          name: "example",
        }),
    },
    {
      id: "notification-api PUT /api/v1/campaign-email/journeys/{companySlug}/{journeyId}",
      params: { companySlug: "acme", journeyId: "j1" },
      call: (c) =>
        c.custd.admin.campaignEmail.saveJourney("acme", "j1", {
          definition: { entry: { kind: "signup" }, steps: [{ id: "example", kind: "send" }] },
          name: "example",
        }),
    },
    {
      id: "notification-api PUT /api/v1/campaign-email/journeys/{companySlug}/{journeyId}/running",
      params: { companySlug: "acme", journeyId: "j1" },
      call: (c) => c.custd.admin.campaignEmail.runJourney("acme", "j1", { running: true }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/newsletters/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.listNewsletters("acme"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/newsletters/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) =>
        c.custd.admin.campaignEmail.scheduleNewsletter("acme", {
          audienceListId: "0198a3b2-0000-7000-8000-000000000001",
          audienceSegmentId: "0198a3b2-0000-7000-8000-000000000001",
          campaign: { revision: "example", values: {} },
          id: "0198a3b2-0000-7000-8000-000000000001",
          scheduledAt: "2026-11-20T06:00:00Z",
        }),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/newsletters/{companySlug}/{newsletterId}/cancel",
      params: { companySlug: "acme", newsletterId: "n1" },
      call: (c) => c.custd.admin.campaignEmail.cancelNewsletter("acme", "n1"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/events",
      params: { companySlug: "acme" },
      call: (c) =>
        c.custd.admin.campaignEmail.recordContactEvent("acme", {
          email: "example",
          id: "example",
          name: "example",
          occurredAt: "2026-11-20T06:00:00Z",
        }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/fields",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.listContactFields("acme"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/fields",
      params: { companySlug: "acme" },
      call: (c) =>
        c.custd.admin.campaignEmail.createContactField("acme", { key: "score", label: "Score", type: "integer" }),
    },
    {
      id: "notification-api PUT /api/v1/campaign-email/contacts/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) =>
        c.custd.admin.campaignEmail.upsertContactProfile("acme", { email: "sample@example.test", values: [] }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/profiles/{profileID}",
      params: { companySlug: "acme", profileID: "0193dcde-33e0-710a-a507-55fc9a4c142b" },
      call: (c) => c.custd.admin.campaignEmail.getContactProfile("acme", "0193dcde-33e0-710a-a507-55fc9a4c142b"),
    },
    {
      id: "notification-api PUT /api/v1/campaign-email/sending-connections/{companySlug}/{stream}",
      params: { companySlug: "acme", stream: "campaign" },
      call: (c) =>
        c.custd.provisioning.dataSpaces.setSendingConnection("acme", "campaign", {
          from: "news@example.invalid",
          token: "send-only",
        }),
    },
    {
      id: "notification-api DELETE /api/v1/campaign-email/sending-connections/{companySlug}/{stream}",
      params: { companySlug: "acme", stream: "transactional" },
      call: (c) => c.custd.provisioning.dataSpaces.removeSendingConnection("acme", "transactional"),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/signup-forms/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.getSignupForm("acme"),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/audience-lists/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.listAudienceLists("acme"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/audience-lists/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.createAudienceList("acme", { name: "Product News" }),
    },
    {
      id: "notification-api PUT /api/v1/campaign-email/signup-forms/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.setSignupForm("acme", false),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/address-checks/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.checkEmailAddresses("acme", { addresses: ["sample@example.test"] }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/inbound-domains/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.listInboundEmailDomains("acme"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/inbound-domains/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.createInboundEmailDomain("acme", { domain: "reply.example.test" }),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/inbound-domains/{companySlug}/{domainId}/verify",
      params: { companySlug: "acme", domainId: "domain-1" },
      call: (c) => c.custd.admin.campaignEmail.verifyInboundEmailDomain("acme", "domain-1"),
    },
    {
      id: "notification-api DELETE /api/v1/campaign-email/inbound-domains/{companySlug}/{domainId}",
      params: { companySlug: "acme", domainId: "domain-1" },
      call: (c) => c.custd.admin.campaignEmail.revokeInboundEmailDomain("acme", "domain-1"),
      response: () => new Response(null, { status: 204 }),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/inbound-messages/{companySlug}/erase",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.eraseInboundEmailMessages("acme", { email: "sample@example.test" }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/tracking-settings/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.getTrackingSettings("acme"),
    },
    {
      id: "notification-api PUT /api/v1/campaign-email/tracking-settings/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) =>
        c.custd.admin.campaignEmail.updateTrackingSettings("acme", {
          trackingEnabled: true,
          openTrackingEnabled: true,
          clickTrackingEnabled: true,
          brandedBaseUrl: "https://track.example.test",
          archiveEnabled: false,
          archiveRetentionDays: 30,
        }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/tracking-metrics/{companySlug}",
      params: { companySlug: "acme" },
      query: { deliveryUuid: "delivery-1", runId: "run-1", journeyId: "journey-1" },
      call: (c) =>
        c.custd.admin.campaignEmail.getTrackingMetrics("acme", {
          deliveryUuid: "delivery-1",
          runId: "run-1",
          journeyId: "journey-1",
        }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/archives/{companySlug}",
      params: { companySlug: "acme" },
      query: { recipient: "sample@example.test", deliveryUuid: "delivery-1" },
      call: (c) =>
        c.custd.admin.campaignEmail.listMessageArchives("acme", {
          recipient: "sample@example.test",
          deliveryUuid: "delivery-1",
        }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/archives/{companySlug}/{deliveryUuid}",
      params: { companySlug: "acme", deliveryUuid: "delivery-1" },
      call: (c) => c.custd.admin.campaignEmail.getMessageArchive("acme", "delivery-1"),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/archives/{companySlug}/export",
      params: { companySlug: "acme" },
      query: { recipient: "sample@example.test", deliveryUuid: "delivery-1" },
      call: (c) =>
        c.custd.admin.campaignEmail.exportMessageArchives("acme", {
          recipient: "sample@example.test",
          deliveryUuid: "delivery-1",
        }),
      response: () => new Response("{}\n", { status: 200, headers: { "content-type": "application/x-ndjson" } }),
    },
    {
      id: "notification-api POST /campaign-email/confirmations/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.requestConfirmation("acme", { email: "sample@example.test" }),
    },
    {
      id: "admin-api GET /api/v1/approvals",
      call: (c) => c.custd.admin.mcpApprovals.list(),
    },
    {
      id: "admin-api GET /api/v1/approvals/{approvalUuid}",
      params: { approvalUuid: "a-1" },
      call: (c) => c.custd.admin.mcpApprovals.get("a-1"),
    },
    {
      id: "admin-api POST /api/v1/approvals/{approvalUuid}/approve",
      params: { approvalUuid: "a-1" },
      call: (c) => c.custd.admin.mcpApprovals.approve("a-1", { proof: "p-1" }),
    },
    {
      id: "admin-api POST /api/v1/approvals/{approvalUuid}/proof",
      params: { approvalUuid: "a-1" },
      call: (c) => c.custd.admin.mcpApprovals.startProof("a-1"),
    },
    {
      id: "admin-api POST /api/v1/approvals/{approvalUuid}/refuse",
      params: { approvalUuid: "a-1" },
      call: (c) => c.custd.admin.mcpApprovals.refuse("a-1"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/archives/{companySlug}/erase",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.eraseMessageArchives("acme", { recipientEmail: "sample@example.test" }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/lead-scoring/rules/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.listLeadScoreRules("acme"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/lead-scoring/rules/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) =>
        c.custd.admin.campaignEmail.createLeadScoreRule("acme", {
          name: "Demo booked",
          triggerKind: "event",
          eventName: "demo.booked",
          points: 20,
        }),
    },
    {
      id: "notification-api PUT /api/v1/campaign-email/lead-scoring/rules/{companySlug}/{ruleId}",
      params: { companySlug: "acme", ruleId: "rule-1" },
      call: (c) =>
        c.custd.admin.campaignEmail.updateLeadScoreRule("acme", "rule-1", {
          name: "Demo booked",
          triggerKind: "event",
          eventName: "demo.booked",
          points: 25,
        }),
    },
    {
      id: "notification-api DELETE /api/v1/campaign-email/lead-scoring/rules/{companySlug}/{ruleId}",
      params: { companySlug: "acme", ruleId: "rule-1" },
      call: (c) => c.custd.admin.campaignEmail.deleteLeadScoreRule("acme", "rule-1"),
      response: () => new Response(null, { status: 204 }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/lead-scoring/scores/{companySlug}",
      params: { companySlug: "acme" },
      query: { email: "sample@example.test", limit: "25" },
      call: (c) => c.custd.admin.campaignEmail.listLeadScores("acme", { email: "sample@example.test", limit: 25 }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/crm-connectors/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) => c.custd.admin.campaignEmail.listCRMConnectors("acme"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/crm-connectors/{companySlug}",
      params: { companySlug: "acme" },
      call: (c) =>
        c.custd.admin.campaignEmail.createCRMConnector("acme", {
          name: "Sales CRM",
          endpointUrl: "https://crm.example.test/sync",
        }),
    },
    {
      id: "notification-api PUT /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}",
      params: { companySlug: "acme", connectorId: "connector-1" },
      call: (c) =>
        c.custd.admin.campaignEmail.updateCRMConnector("acme", "connector-1", {
          name: "Sales CRM",
          endpointUrl: "https://crm.example.test/sync",
        }),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/revoke",
      params: { companySlug: "acme", connectorId: "connector-1" },
      call: (c) => c.custd.admin.campaignEmail.revokeCRMConnector("acme", "connector-1"),
    },
    {
      id: "notification-api POST /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/sync",
      params: { companySlug: "acme", connectorId: "connector-1" },
      call: (c) =>
        c.custd.admin.campaignEmail.queueCRMSync("acme", "connector-1", {
          email: "sample@example.test",
          idempotencyKey: "sync-1",
        }),
    },
    {
      id: "notification-api GET /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/deliveries",
      params: { companySlug: "acme", connectorId: "connector-1" },
      query: { limit: "25" },
      call: (c) => c.custd.admin.campaignEmail.listCRMSyncDeliveries("acme", "connector-1", { limit: 25 }),
    },
    {
      id: "admin-api POST /api/v1/admin/campaign-email-revisions",
      query: acme,
      call: (c) => c.custd.admin.campaignEmail.createRevision({ artifactJson: "example", revision: "example" }, "acme"),
    },
    {
      id: "admin-api GET /api/v1/admin/campaign-email-revisions/{revision}",
      params: { revision: "revision-1" },
      query: acme,
      call: (c) => c.custd.admin.campaignEmail.getRevision("revision-1", "acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/campaign-email-revisions/{revision}/render",
      params: { revision: "revision-1" },
      call: (c) => c.custd.admin.campaignEmail.renderRevision("revision-1", { slots: {} }),
    },
    {
      id: "admin-api POST /api/v1/admin/campaign-email-revisions/{revision}/preview",
      params: { revision: "revision-1" },
      call: (c) => c.custd.admin.campaignEmail.previewRevision("revision-1", { slots: {} }),
    },
    {
      id: "admin-api POST /api/v1/admin/campaign-email-runs",
      query: acme,
      call: (c) =>
        c.custd.admin.campaignEmail.startRun(
          {
            audienceDigest: "example",
            audienceListId: "0198a3b2-0000-7000-8000-000000000001",
            audienceSegmentId: "0198a3b2-0000-7000-8000-000000000001",
            campaign: { revision: "example", values: {} },
            id: "0198a3b2-0000-7000-8000-000000000001",
            recipients: ["example"],
            scheduledAt: "2026-11-20T06:00:00Z",
          },
          "acme",
        ),
    },
    {
      id: "admin-api GET /api/v1/admin/campaign-email-runs/{runId}",
      params: { runId: "runId-1" },
      query: acme,
      call: (c) => c.custd.admin.campaignEmail.getRun("runId-1", "acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/campaign-email-runs/{runId}/cancel",
      params: { runId: "runId-1" },
      query: acme,
      call: (c) => c.custd.admin.campaignEmail.cancelRun("runId-1", "acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/campaign-email-permissions/check",
      query: acme,
      call: (c) => c.custd.admin.campaignEmail.checkPermission({ email: "a@example.com" }, "acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/campaign-email-permissions/confirm",
      query: acme,
      call: (c) =>
        c.custd.admin.campaignEmail.confirmPermission(
          { confirmedAt: "2026-11-20T06:00:00Z", email: "example", evidenceRef: "example", source: "example" },
          "acme",
        ),
    },
    {
      id: "admin-api POST /api/v1/admin/campaign-email-permissions/withdraw",
      query: acme,
      call: (c) => c.custd.admin.campaignEmail.withdrawPermission({ email: "a@example.com" }, "acme"),
    },
    {
      id: "admin-api GET /api/v1/admin/event-types",
      query: acme,
      call: (c) => c.custd.admin.eventTypes.list("acme"),
    },
    {
      id: "admin-api PATCH /api/v1/admin/event-types/{slug}",
      params: { slug: "page-view" },
      query: acme,
      call: (c) => c.custd.admin.eventTypes.update("page-view", { retentionDays: 30 }, "acme"),
      response: () => new Response(null, { status: 204 }),
    },
    { id: "admin-api GET /api/v1/admin/event-categories", call: (c) => c.custd.admin.eventTypes.listCategories() },
    {
      id: "admin-api PATCH /api/v1/admin/event-categories/{slug}",
      params: { slug: "audit" },
      call: (c) => c.custd.admin.eventTypes.updateCategory("audit", { retentionDays: null, isAudit: true }),
      response: () => new Response(null, { status: 204 }),
    },
    {
      id: "admin-api GET /api/v1/error-issues",
      query: { companySlug: "acme", appEnvironmentId: "env-1", state: "open", limit: "20" },
      call: (c) =>
        c.custd.admin.errorIssues.list({
          companySlug: "acme",
          siteUuid: "site-1",
          appEnvironmentId: "env-1",
          state: "open",
          codePath: "src/cases.ts",
          codeFunction: "Case.close",
          traceId: "trace-1",
          sort: "recent",
          limit: 20,
          cursor: "cursor-1",
        }),
    },
    {
      id: "admin-api GET /api/v1/error-issues/{issueUuid}",
      params: { issueUuid: "issueUuid-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.get("issueUuid-1", "acme"),
    },
    {
      id: "admin-api POST /api/v1/error-issues/{issueUuid}/state",
      params: { issueUuid: "issueUuid-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.setState("issueUuid-1", "resolved", "acme"),
    },
    {
      id: "admin-api PUT /api/v1/sites/{siteUuid}/app-environment",
      params: { siteUuid: "site-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.setSiteAppEnvironment("site-1", "env-1", "acme"),
    },
    {
      id: "admin-api GET /api/v1/sites/app-link-suggestions",
      query: acme,
      call: (c) => c.custd.admin.errorIssues.listSiteAppLinkSuggestions("acme"),
    },
    {
      id: "admin-api PUT /api/v1/sites/{siteUuid}/error-message-capture",
      params: { siteUuid: "site-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.setSiteErrorMessageCapture("site-1", true, "acme"),
    },
    {
      id: "admin-api GET /api/v1/sites/{siteUuid}/mobile-error-keys",
      params: { siteUuid: "site-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.listSiteMobileErrorKeys("site-1", "acme"),
    },
    {
      id: "admin-api POST /api/v1/sites/{siteUuid}/mobile-error-keys",
      params: { siteUuid: "site-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.createSiteMobileErrorKey("site-1", { name: "ios-prod" }, "acme"),
    },
    {
      id: "admin-api POST /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}/rotate",
      params: { siteUuid: "site-1", keyUuid: "key-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.rotateSiteMobileErrorKey("site-1", "key-1", { overlapHours: 24 }, "acme"),
    },
    {
      id: "admin-api PUT /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}/enabled",
      params: { siteUuid: "site-1", keyUuid: "key-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.setSiteMobileErrorKeyEnabled("site-1", "key-1", false, "acme"),
    },
    {
      id: "admin-api DELETE /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}",
      params: { siteUuid: "site-1", keyUuid: "key-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.revokeSiteMobileErrorKey("site-1", "key-1", "acme"),
      response: () => new Response(null, { status: 204 }),
    },
    {
      id: "admin-api GET /api/v1/sites/{siteUuid}/trace-keys",
      params: { siteUuid: "site-1" },
      query: acme,
      call: (c) => c.custd.admin.sites.listTraceKeys("site-1", acme),
    },
    {
      id: "admin-api POST /api/v1/sites/{siteUuid}/trace-keys",
      params: { siteUuid: "site-1" },
      query: acme,
      call: (c) => c.custd.admin.sites.createTraceKey("site-1", { signals: ["metrics"] }, acme),
    },
    {
      id: "admin-api POST /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}/rotate",
      params: { siteUuid: "site-1", keyUuid: "key-1" },
      query: acme,
      call: (c) => c.custd.admin.sites.rotateTraceKey("site-1", "key-1", { overlapHours: 24 }, acme),
    },
    {
      id: "admin-api PUT /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}/enabled",
      params: { siteUuid: "site-1", keyUuid: "key-1" },
      query: acme,
      call: (c) => c.custd.admin.sites.setTraceKeyEnabled("site-1", "key-1", { enabled: false }, acme),
    },
    {
      id: "admin-api DELETE /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}",
      params: { siteUuid: "site-1", keyUuid: "key-1" },
      query: acme,
      call: (c) => c.custd.admin.sites.revokeTraceKey("site-1", "key-1", acme),
      response: () => new Response(null, { status: 204 }),
    },
    {
      id: "admin-api PUT /api/v1/sites/{siteUuid}/mobile-error-intake",
      params: { siteUuid: "site-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.setSiteMobileErrorIntakeEnabled("site-1", false, "acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/environments/{environmentId}/server-error-site",
      params: { environmentId: "env-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.ensureEnvironmentServerErrorSite("env-1", "acme"),
    },
    {
      id: "admin-api POST /api/v1/admin/environments/{environmentId}/server-error-site/rotate-key",
      params: { environmentId: "env-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.rotateEnvironmentServerErrorSiteKey("env-1", "acme"),
    },
    {
      id: "admin-api PUT /api/v1/admin/environments/{environmentId}/server-error-site/enabled",
      params: { environmentId: "env-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.setEnvironmentServerErrorSiteEnabled("env-1", true, "acme"),
    },
    {
      id: "admin-api GET /api/v1/admin/environments/{environmentId}/alert-recipients",
      params: { environmentId: "env-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.getEnvironmentAlertRecipients("env-1", "acme"),
    },
    {
      id: "admin-api PUT /api/v1/admin/environments/{environmentId}/alert-recipients",
      params: { environmentId: "env-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.setEnvironmentAlertRecipients("env-1", ["user-1"], "acme"),
    },
    {
      id: "admin-api PUT /api/v1/admin/environments/{environmentId}/error-message-capture",
      params: { environmentId: "env-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.setEnvironmentErrorMessageCapture("env-1", true, "acme"),
    },
    {
      id: "admin-api GET /api/v1/error-sourcemaps",
      query: { companySlug: "acme", siteUuid: "site-1", releaseName: "1.0.0" },
      call: (c) =>
        c.custd.admin.errorIssues.listErrorSourceMaps({
          companySlug: "acme",
          siteUuid: "site-1",
          releaseName: "1.0.0",
        }),
    },
    {
      id: "admin-api POST /api/v1/error-sourcemaps",
      query: acme,
      call: (c) =>
        c.custd.admin.errorIssues.uploadErrorSourceMap(
          { siteUuid: "site-1", releaseName: "1.0.0", artifactPath: "dist/app.js.map", content: "{}" },
          "acme",
        ),
    },
    {
      id: "admin-api DELETE /api/v1/error-sourcemaps/{sourceMapUuid}",
      params: { sourceMapUuid: "sm-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.deleteErrorSourceMap("sm-1", "acme"),
      response: () => new Response(null, { status: 204 }),
    },
    {
      id: "admin-api DELETE /api/v1/error-sourcemaps/releases",
      query: { siteUuid: "site-1", releaseName: "1.0.0", companySlug: "acme" },
      call: (c) =>
        c.custd.admin.errorIssues.deleteErrorSourceMapsByRelease({
          siteUuid: "site-1",
          releaseName: "1.0.0",
          companySlug: "acme",
        }),
    },
    {
      id: "admin-api GET /api/v1/releases/retention-horizon",
      query: { companySlug: "acme" },
      call: (c) => c.custd.admin.errorIssues.getReleaseRetentionHorizon("acme"),
    },
    {
      id: "admin-api POST /api/v1/releases/commits",
      query: acme,
      call: (c) =>
        c.custd.admin.errorIssues.upsertReleaseCommit(
          { repository: "haakco/app", releaseName: "1.0.0", commitSha: "deadbeef" },
          "acme",
        ),
    },
    {
      id: "admin-api GET /api/v1/error-issues/exports",
      query: acme,
      call: (c) => c.custd.admin.errorIssues.listErrorIssueExports("acme"),
    },
    {
      id: "admin-api POST /api/v1/error-issues/exports",
      query: acme,
      call: (c) => c.custd.admin.errorIssues.createErrorIssueExport({ format: "json" }, "acme"),
    },
    {
      id: "admin-api GET /api/v1/error-issues/exports/{exportUuid}",
      params: { exportUuid: "exp-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.getErrorIssueExport("exp-1", "acme"),
    },
    {
      id: "admin-api GET /api/v1/error-issues/exports/{exportUuid}/download",
      params: { exportUuid: "exp-1" },
      query: acme,
      call: (c) => c.custd.admin.errorIssues.downloadErrorIssueExport("exp-1", "acme"),
      response: () => new Response("uuid,title\n", { status: 200, headers: { "content-type": "text/csv" } }),
    },
    {
      id: "admin-api POST /api/v1/managed-audit/provision",
      call: (c) =>
        c.custd.admin.managedAudit.provisionProducer({
          companySlug: "acme",
          producerSlug: "audit",
          scopeTemplate: "managed-audit",
        }),
      response: () =>
        new Response(JSON.stringify({ clientId: "client-1", clientSecret: "secret" }), {
          status: 201,
          headers: { "content-type": "application/json" },
        }),
    },
  ],
  decoded: [
    "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-revisions",
    "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-revisions/{revision}/preview",
    "admin-api DELETE /api/v1/error-sourcemaps/releases",
    "admin-api GET /api/v1/admin/campaign-email-runs/{runId}",
    "admin-api GET /api/v1/admin/environments/{environmentId}/alert-recipients",
    "admin-api GET /api/v1/admin/event-categories",
    "admin-api GET /api/v1/admin/event-types",
    "admin-api GET /api/v1/admin/notification-webhooks",
    "admin-api GET /api/v1/error-issues",
    "admin-api GET /api/v1/error-issues/exports",
    "admin-api GET /api/v1/error-issues/exports/{exportUuid}",
    "admin-api GET /api/v1/error-issues/{issueUuid}",
    "admin-api GET /api/v1/error-sourcemaps",
    "admin-api GET /api/v1/sites/app-link-suggestions",
    "admin-api GET /api/v1/sites/{siteUuid}/mobile-error-keys",
    "admin-api GET /api/v1/sites/{siteUuid}/trace-keys",
    "admin-api POST /api/v1/admin/campaign-email-runs",
    "admin-api POST /api/v1/admin/campaign-email-runs/{runId}/cancel",
    "admin-api POST /api/v1/admin/email-relay/{tenantSlug}/test-send",
    "admin-api POST /api/v1/admin/environments/{environmentId}/server-error-site",
    "admin-api POST /api/v1/admin/environments/{environmentId}/server-error-site/rotate-key",
    "admin-api POST /api/v1/error-issues/exports",
    "admin-api POST /api/v1/error-issues/{issueUuid}/state",
    "admin-api POST /api/v1/error-sourcemaps",
    "admin-api POST /api/v1/releases/commits",
    "admin-api POST /api/v1/sites/{siteUuid}/mobile-error-keys",
    "admin-api POST /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}/rotate",
    "admin-api POST /api/v1/sites/{siteUuid}/trace-keys",
    "admin-api POST /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}/rotate",
    "admin-api PUT /api/v1/admin/environments/{environmentId}/alert-recipients",
    "admin-api PUT /api/v1/admin/environments/{environmentId}/error-message-capture",
    "admin-api PUT /api/v1/admin/environments/{environmentId}/server-error-site/enabled",
    "admin-api PUT /api/v1/sites/{siteUuid}/app-environment",
    "admin-api PUT /api/v1/sites/{siteUuid}/error-message-capture",
    "admin-api PUT /api/v1/sites/{siteUuid}/mobile-error-intake",
    "admin-api PUT /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}/enabled",
    "admin-api PUT /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}/enabled",
  ],
};
