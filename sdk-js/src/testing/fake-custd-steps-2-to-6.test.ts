import { describe, expect, it, vi } from "vitest";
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

  it("never serves cache on 401/403 even when prior allow was cached", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-06-01T12:00:00Z"));
      for (const status of [401, 403]) {
        let phase: "allow" | "denied" = "allow";
        const fetchStub = (async () => {
          if (phase === "allow") {
            return new Response(
              JSON.stringify({
                allowed: true,
                reason: "allowed",
                planKey: "pro",
                status: "active",
                cacheTtlSeconds: 60,
              }),
              { status: 200, headers: { "content-type": "application/json" } },
            );
          }
          return new Response(JSON.stringify({ title: "auth failed", status }), {
            status,
            headers: { "content-type": "application/problem+json" },
          });
        }) as typeof fetch;

        const client = new CustdClient({
          baseUrl: "https://api.custd.test",
          getToken: () => "fake-token",
          fetch: fetchStub,
          environmentId: "env-1",
        });

        const first = await client.app.entitlements.checkCached("org-1", { feature: "sso" });
        expect(first.allowed).toBe(true);

        vi.advanceTimersByTime(61_000);
        phase = "denied";

        await expect(client.app.entitlements.checkCached("org-1", { feature: "sso" })).rejects.toMatchObject({
          status,
        });
        await expect(client.app.entitlements.may("org-1", "sso")).rejects.toMatchObject({ status });
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("serves stale_cache_unavailable on 503/network error when warm cache exists", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-06-01T12:00:00Z"));
      for (const mode of ["503", "network"] as const) {
        let phase: "allow" | "outage" = "allow";
        const fetchStub = (async () => {
          if (phase === "allow") {
            return new Response(
              JSON.stringify({
                allowed: true,
                reason: "allowed",
                planKey: "pro",
                status: "active",
                cacheTtlSeconds: 60,
              }),
              { status: 200, headers: { "content-type": "application/json" } },
            );
          }
          if (mode === "503") {
            return new Response(JSON.stringify({ title: "unavailable", status: 503 }), {
              status: 503,
              headers: { "content-type": "application/problem+json" },
            });
          }
          throw new Error("network down");
        }) as typeof fetch;

        const client = new CustdClient({
          baseUrl: "https://api.custd.test",
          getToken: () => "fake-token",
          fetch: fetchStub,
          environmentId: "env-1",
        });

        const first = await client.app.entitlements.checkCached("org-1", { feature: "sso" });
        expect(first.allowed).toBe(true);

        vi.advanceTimersByTime(61_000);
        phase = "outage";

        const stale = await client.app.entitlements.checkCached("org-1", { feature: "sso" });
        expect(stale.allowed).toBe(true);
        expect(stale.reason).toBe("stale_cache_unavailable");
        expect(await client.app.entitlements.may("org-1", "sso")).toBe(true);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("fails closed on 503 and network errors when cache is cold", async () => {
    for (const mode of ["503", "network"] as const) {
      const failingFetch = (async () => {
        if (mode === "503") {
          return new Response(JSON.stringify({ title: "unavailable", status: 503 }), {
            status: 503,
            headers: { "content-type": "application/problem+json" },
          });
        }
        throw new Error("network down");
      }) as typeof fetch;
      const client = new CustdClient({
        baseUrl: "https://api.custd.test",
        getToken: () => "fake-token",
        fetch: failingFetch,
        environmentId: "env-1",
      });
      await expect(client.app.entitlements.checkCached("org-1", { feature: "sso" })).rejects.toThrow();
      await expect(client.app.entitlements.may("org-1", "sso")).rejects.toThrow();
    }
  });

  it("mirrors realistic notification-api channel routing and quiet hours in FakeCustd", async () => {
    const fake = new FakeCustd({ now: () => Date.parse("2026-06-01T23:30:00Z") });
    const client = new CustdClient({
      baseUrl: fake.apiBaseUrl,
      getToken: () => "fake-token",
      fetch: fake.fetch,
      environmentId: fake.environmentId,
    });

    // Email missing recipientEmail skips and falls through to SMS, returning queued.
    const smsFallback = await client.app.inbox.notify({
      sourceKey: "src-sms-1",
      recipientSubject: "patient-1",
      eventKey: "appointment.reminder",
      title: "Reminder",
      body: "Appointment tomorrow",
      recipientPhone: "+27820001111",
      preferredChannels: ["email", "sms"],
    });
    expect(smsFallback.status).toBe("queued");
    expect(smsFallback.chosenChannel).toBe("sms");
    expect(smsFallback.notificationId).toBeTruthy();
    expect(smsFallback.attempts).toEqual([
      { channel: "email", outcome: "skipped", reason: "missing_recipient_email" },
      { channel: "sms", outcome: "queued", deliveryId: smsFallback.notificationId },
    ]);

    // Email with contact and content returns queued.
    const emailQueued = await client.app.inbox.notify({
      sourceKey: "src-email-1",
      recipientSubject: "patient-2",
      eventKey: "appointment.reminder",
      title: "Reminder",
      body: "Appointment tomorrow",
      recipientEmail: "patient@example.com",
      preferredChannels: ["email"],
    });
    expect(emailQueued.status).toBe("queued");
    expect(emailQueued.chosenChannel).toBe("email");
    expect(emailQueued.notificationId).toBeTruthy();
    expect(emailQueued.attempts).toEqual([
      { channel: "email", outcome: "queued", deliveryId: emailQueued.notificationId },
    ]);

    // Missing templateKey and body skips all channels and returns failed with empty chosenChannel/notificationId.
    const failed = await client.app.inbox.notify({
      sourceKey: "src-fail-1",
      recipientSubject: "patient-3",
      eventKey: "appointment.reminder",
      title: "Reminder",
      body: "",
      recipientEmail: "patient@example.com",
      recipientPhone: "+27820001111",
      preferredChannels: ["email", "sms"],
    });
    expect(failed.status).toBe("failed");
    expect(failed.chosenChannel).toBe("");
    expect(failed.notificationId).toBe("");
    expect(failed.attempts).toEqual([
      { channel: "email", outcome: "skipped", reason: "missing_template" },
      { channel: "sms", outcome: "skipped", reason: "missing_template" },
    ]);

    // in_app delivers immediately with deliveryId == notificationId.
    const inApp = await client.app.inbox.notify({
      sourceKey: "src-inapp-1",
      recipientSubject: "patient-4",
      eventKey: "welcome",
      title: "Welcome",
      body: "Hello",
      preferredChannels: ["in_app"],
    });
    expect(inApp.status).toBe("delivered");
    expect(inApp.chosenChannel).toBe("in_app");
    expect(inApp.notificationId).toBeTruthy();
    expect(inApp.attempts).toEqual([{ channel: "in_app", outcome: "delivered", deliveryId: inApp.notificationId }]);

    // Quiet hours (non-urgent) schedules at most one external channel (never both email and sms).
    await client.app.inbox.updatePreferences("patient-quiet", {
      quietHoursEnabled: true,
      quietHoursStart: "22:00",
      quietHoursEnd: "07:00",
      timezone: "UTC",
    });
    const quietRes = await client.app.inbox.notify({
      sourceKey: "src-quiet-1",
      recipientSubject: "patient-quiet",
      eventKey: "appointment.reminder",
      title: "Reminder",
      body: "See you soon",
      recipientEmail: "quiet@example.com",
      recipientPhone: "+27820002222",
      preferredChannels: ["email", "sms"],
    });
    expect(quietRes.status).toBe("deferred_quiet_hours");
    expect(quietRes.delayedUntil).toBeTruthy();
    expect(quietRes.chosenChannel).toBe("email");
    const deferredAttempts = quietRes.attempts.filter((a) => a.outcome === "deferred_quiet_hours");
    expect(deferredAttempts).toHaveLength(1);
    expect(deferredAttempts[0].channel).toBe("email");

    // Urgent bypasses quiet hours and immediately queues email.
    const urgentRes = await client.app.inbox.notify({
      sourceKey: "src-quiet-urgent",
      recipientSubject: "patient-quiet",
      eventKey: "security.alert",
      title: "Urgent",
      body: "Act now",
      recipientEmail: "quiet@example.com",
      recipientPhone: "+27820002222",
      urgent: true,
      preferredChannels: ["email", "sms"],
    });
    expect(urgentRes.status).toBe("queued");
    expect(urgentRes.chosenChannel).toBe("email");
  });
});
