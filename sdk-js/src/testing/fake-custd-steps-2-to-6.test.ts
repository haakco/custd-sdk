import { describe, expect, it } from "vitest";
import { CustdClient } from "../index.js";
import { FakeCustd } from "./fake-custd.js";

describe("AppClient Steps 2–6 with FakeCustd", () => {
  it("exercises teams, inbox, apiKeys, org audit, webhooks, jobs, plans/entitlements, flags, search, imports/csv, pdf", async () => {
    const fake = new FakeCustd();
    const client = new CustdClient({
      baseUrl: fake.apiBaseUrl,
      getToken: () => "fake-token",
      fetch: fake.fetch,
      environmentId: fake.environmentId,
      issuer: fake.origin,
      applicationAudience: fake.audience,
    });
    const orgId = "org-1";

    // Step 2: Teams
    fake.addOrgMember(orgId, {
      membershipId: "mem-1",
      subject: "user-1",
      role: "owner",
      roles: ["owner"],
      permissions: ["team.manage"],
      joinedAt: "2026-01-01T00:00:00Z",
    });
    const inv = await client.app.teams.createInvitation(orgId, { email: "new@example.com", role: "member" });
    expect(inv.inviteToken).toBeTruthy();
    const members = await client.app.teams.listMembers(orgId);
    expect(members.members).toHaveLength(1);
    expect(members.invitations).toHaveLength(1);
    await client.app.teams.updateMemberRoles(orgId, "mem-1", { role: "admin" });
    const orgs = await client.app.teams.listPrincipalOrganisations("user-1");
    expect(orgs.organisations).toHaveLength(1);
    await client.app.teams.revokeInvitation(orgId, inv.invitation.invitationId);
    await client.app.teams.removeMember(orgId, "mem-1");

    // Step 3: Notification Centre
    const notif = await client.app.inbox.notify({
      sourceKey: "src-1",
      recipientSubject: "user-1",
      eventKey: "welcome",
      title: "Hello",
      body: "World",
    });
    expect(notif.notificationId).toBeTruthy();
    const inbox = await client.app.inbox.list("user-1", { unreadOnly: true });
    expect(inbox.unreadCount).toBe(1);
    await client.app.inbox.markRead("user-1", notif.notificationId ?? "");
    await client.app.inbox.markAllRead("user-1");
    await client.app.inbox.updatePreferences("user-1", { quietHoursEnabled: true, timezone: "UTC" });
    const prefs = await client.app.inbox.getPreferences("user-1");
    expect(prefs.quietHoursEnabled).toBe(true);

    // Step 4: Customer API Keys, Org Audit, Webhooks, Durable Jobs
    const createdKey = await client.app.apiKeys.create(orgId, { name: "CI", scopes: ["read"] });
    expect(createdKey.rawKey).toBeTruthy();
    expect((await client.app.apiKeys.verify(createdKey.rawKey)).valid).toBe(true);
    await client.app.apiKeys.revoke(orgId, createdKey.key.id);
    expect((await client.app.apiKeys.verify(createdKey.rawKey)).valid).toBe(false);

    await client.app.audit.recordEnvironmentEvents({
      events: [
        {
          eventId: "ev-1",
          action: "doc.update",
          resourceType: "doc",
          outcome: "success",
          occurredAt: "2026-01-01T00:00:00Z",
        },
      ],
    });
    const orgAudit = await client.app.audit.listOrgEvents(orgId, { action: "doc.update" });
    expect(orgAudit.events).toHaveLength(1);

    const wh = await client.app.webhooks.create(orgId, {
      url: "https://customer.example/hook",
      events: ["invoice.paid"],
    });
    expect(wh.signingSecret).toBeTruthy();
    const emitted = await client.app.webhooks.emit(orgId, { eventType: "invoice.paid", payload: { id: "1" } });
    expect(emitted.matchedCount).toBe(1);
    await client.app.webhooks.replayDelivery(orgId, emitted.deliveries[0].id);
    await client.app.webhooks.delete(orgId, wh.id);

    const job = await client.app.jobs.enqueue({ jobKey: "sync", targetUrl: "https://app.example/jobs/sync" });
    expect(job.status).toBe("queued");
    expect((await client.app.jobs.cancel(job.id)).status).toBe("cancelled");
    expect((await client.app.jobs.retry(job.id)).status).toBe("queued");

    // Step 5: Plans, Entitlements, Feature Flags
    await client.app.entitlements.upsertPlan("pro", { name: "Pro", features: ["sso"], limits: { seats: 5 } });
    await client.app.entitlements.upsertOrgPlan(orgId, { planKey: "pro" });
    expect(await client.app.entitlements.may(orgId, "sso")).toBe(true);
    expect(await client.app.entitlements.may(orgId, "enterprise")).toBe(false);
    await client.app.featureFlags.upsert("dark_mode", {
      description: "Dark mode",
      defaultEnabled: false,
      orgOverrides: { [orgId]: true },
    });
    expect(await client.app.featureFlags.isEnabled(orgId, "dark_mode")).toBe(true);

    // Step 6: Search, CSV Import/Export, PDF
    await client.app.search.indexDocuments(orgId, {
      documents: [
        {
          docId: "d1",
          entityType: "invoice",
          title: "Acme Invoice",
          body: "Total $50",
          requiredPermissions: ["billing.read"],
        },
      ],
    });
    const res = await client.app.search.query(orgId, { query: "Acme", callerPermissions: ["billing.read"] });
    expect(res.total).toBe(1);

    const imp = await client.app.imports.create(orgId, {
      filename: "contacts.csv",
      csvContent: "email\na@example.com\n",
    });
    expect(imp.totalRows).toBe(1);
    await client.app.imports.commit(orgId, imp.importId);
    await client.app.imports.undo(orgId, imp.importId);
    const exported = await client.app.imports.exportCsv(orgId, {
      filename: "out.csv",
      columns: ["note"],
      rows: [{ note: "=SUM(A1:A2)" }],
      neutralizeFormulas: true,
    });
    expect(exported.csv).toContain("'=SUM(A1:A2)");

    await client.app.pdf.publishTemplate({ templateKey: "invoice", name: "Invoice", htmlTemplate: "<h1>Hi</h1>" });
    const pdf = await client.app.pdf.render({ templateKey: "invoice" });
    expect(pdf.byteSize).toBeGreaterThan(0);
  });

  it("fails open when Custd is unreachable on cached entitlement checks", async () => {
    const failingFetch = (async () => {
      throw new Error("network down");
    }) as typeof fetch;
    const client = new CustdClient({
      baseUrl: "https://api.custd.test",
      getToken: () => "fake-token",
      fetch: failingFetch,
      environmentId: "env-1",
    });
    const decision = await client.app.entitlements.checkCached("org-1", { feature: "sso" });
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toBe("fail_open_unavailable");
  });
});
