import { describe, expect, it, vi } from "vitest";
import { CustdClient } from "../index.js";
import { FakeCustd } from "./fake-custd.js";

function clientOf(fake: FakeCustd): CustdClient {
  return new CustdClient({
    baseUrl: fake.apiBaseUrl,
    getToken: () => "fake-token",
    fetch: fake.fetch,
    environmentId: fake.environmentId,
  });
}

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
      role: "administrator",
      roles: ["administrator"],
      permissions: ["team.manage", "read"],
      joinedAt: "2026-01-01T00:00:00Z",
      email: "ada@example.com",
      emailVerified: true,
    });
    fake.addOrgMember(orgId, {
      membershipId: "mem-2",
      subject: "user-2",
      role: "member",
      roles: ["member"],
      permissions: ["read"],
      joinedAt: "2026-01-02T00:00:00Z",
      email: "grace@example.com",
      emailVerified: true,
    });
    const actorSubject = "user-1";
    const inv = await client.app.teams.createInvitation(orgId, {
      email: "new@example.com",
      role: "member",
      actorSubject,
    });
    expect(inv.inviteToken).toBeTruthy();
    const members = await client.app.teams.listMembers(orgId);
    expect(members.members).toMatchObject([
      { email: "ada@example.com", emailVerified: true },
      { email: "grace@example.com", emailVerified: true },
    ]);
    expect(members.invitations).toHaveLength(1);
    await client.app.teams.updateMemberRoles(orgId, "mem-2", { role: "viewer", actorSubject });
    const orgs = await client.app.teams.listPrincipalOrganisations("user-1");
    expect(orgs.organisations).toHaveLength(1);
    await client.app.teams.revokeInvitation(orgId, inv.invitation.invitationId, actorSubject);
    await client.app.teams.removeMember(orgId, "mem-2", actorSubject);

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
    const createdKey = await client.app.apiKeys.create(orgId, { name: "CI", scopes: ["read"], actorSubject });
    expect(createdKey.rawKey).toBeTruthy();
    expect((await client.app.apiKeys.verify(createdKey.rawKey)).valid).toBe(true);
    await client.app.apiKeys.revoke(orgId, createdKey.key.id, actorSubject);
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
    fake.setJobStatus(job.id, "needs_attention");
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

  it("maps, checks, fixes and commits an import once, as Custd does", async () => {
    const { imports } = clientOf(new FakeCustd()).app;
    const { importId, errorRows } = await imports.create("org-1", {
      filename: "tasks.csv",
      csvContent: "Name,Owner\nPack boxes,Ada\n,Grace\n",
      mapping: { title: "Name" },
      schema: [{ name: "title", type: "string", required: true }],
    });
    expect(errorRows).toBe(1);
    await expect(imports.commit("org-1", importId, { skipInvalid: false })).rejects.toMatchObject({
      status: 422,
      code: "import_has_errors",
    });
    await imports.patchRows("org-1", importId, { rows: [{ rowNumber: 2, values: { Name: "Call the bank" } }] });
    const fixed = await imports.get("org-1", importId);
    expect(fixed.rows.map((row) => row.mapped)).toEqual([{ title: "Pack boxes" }, { title: "Call the bank" }]);
    await imports.commit("org-1", importId);
    await expect(imports.commit("org-1", importId)).rejects.toMatchObject({
      status: 409,
      code: "invalid_import_state",
    });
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

  it("reports an outage instead of an expired denial, and keeps at most 10,000 decisions", async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      let up = true;
      const client = new CustdClient({
        baseUrl: "https://api.custd.test",
        getToken: () => "fake-token",
        fetch: (async () => {
          calls += 1;
          const body = { allowed: false, reason: "not_in_plan", planKey: "pro", status: "active", cacheTtlSeconds: 60 };
          return new Response(JSON.stringify(up ? body : { status: 503 }), { status: up ? 200 : 503 });
        }) as typeof fetch,
        environmentId: "env-1",
      });
      const { entitlements } = client.app;
      const check = (currentUsage: number) => entitlements.checkCached("org-1", { limitKey: "seats", currentUsage });

      for (let usage = 0; usage <= 10_000; usage += 1) await check(usage);
      calls = 0;
      await check(10_000);
      expect(calls).toBe(0);
      await check(0);
      expect(calls).toBe(1);

      up = false;
      vi.advanceTimersByTime(61_000);
      await expect(check(10_000)).rejects.toMatchObject({ status: 503 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("refuses an organisation change that names nobody, and a key that outranks its creator", async () => {
    const fake = new FakeCustd();
    fake.addOrgMember("org-1", {
      membershipId: "mem-1",
      subject: "user-1",
      role: "member",
      roles: ["member"],
      permissions: ["read"],
      joinedAt: "2026-01-01T00:00:00Z",
      emailVerified: false,
    });
    const { teams, apiKeys } = clientOf(fake).app;
    const refused = { status: 403, code: "privilege_escalation_refused" };

    await expect(teams.createInvitation("org-1", { email: "a@example.com" })).rejects.toMatchObject(refused);
    await expect(teams.updateMemberRoles("org-1", "mem-1", { role: "member" })).rejects.toMatchObject(refused);
    await expect(teams.removeMember("org-1", "mem-1", "")).rejects.toMatchObject(refused);
    await expect(apiKeys.create("org-1", { name: "CI", scopes: ["read"] })).rejects.toMatchObject(refused);
    await expect(
      apiKeys.create("org-1", { name: "CI", scopes: ["read", "write"], actorSubject: "user-1" }),
    ).rejects.toMatchObject(refused);
    const created = await apiKeys.create("org-1", { name: "CI", scopes: ["read"], actorSubject: "user-1" });
    expect(created.key.createdBy).toBe("user-1");
    await apiKeys.revoke("org-1", created.key.id, "user-1");
  });

  it("enforces G7 team-write authorization and built-in role rank bounds in FakeCustd", async () => {
    const fake = new FakeCustd();
    const orgId = "org-g7";
    const seedMember = (
      membershipId: string,
      subject: string,
      role: string,
      permissions: string[],
      roles: string[] = [role],
    ) => {
      fake.addOrgMember(orgId, {
        membershipId,
        subject,
        role,
        roles,
        permissions,
        joinedAt: "2026-01-01T00:00:00Z",
        emailVerified: true,
      });
    };

    seedMember("mem-admin", "sub-admin", "administrator", []);
    seedMember("mem-admin-2", "sub-admin-2", "administrator", []);
    seedMember("mem-mgr", "sub-mgr", "member", ["team.manage"]);
    seedMember("mem-member", "sub-member", "member", ["read"]);
    seedMember("mem-viewer", "sub-viewer", "viewer", []);
    seedMember("mem-viewer-2", "sub-viewer-2", "viewer", []);
    seedMember("mem-target-member", "sub-target-member", "member", []);
    seedMember("mem-target-viewer", "sub-target-viewer", "viewer", []);

    const { teams } = clientOf(fake).app;
    const refused = { status: 403, code: "privilege_escalation_refused" };

    // Seed pending invitations via administrator so non-admins can be tested against revoking them.
    const adminInv = await teams.createInvitation(orgId, {
      email: "admin-invitee@example.com",
      role: "administrator",
      actorSubject: "sub-admin",
    });
    const memberInv = await teams.createInvitation(orgId, {
      email: "member-invitee@example.com",
      role: "member",
      actorSubject: "sub-admin",
    });
    const viewerInv = await teams.createInvitation(orgId, {
      email: "viewer-invitee@example.com",
      role: "viewer",
      actorSubject: "sub-admin",
    });

    // 1. Viewer without team.manage is refused on all 4 team writes, even targeting a viewer.
    await expect(
      teams.createInvitation(orgId, { email: "v@example.com", role: "viewer", actorSubject: "sub-viewer" }),
    ).rejects.toMatchObject(refused);
    await expect(teams.revokeInvitation(orgId, viewerInv.invitation.invitationId, "sub-viewer")).rejects.toMatchObject(
      refused,
    );
    await expect(
      teams.updateMemberRoles(orgId, "mem-viewer-2", { role: "viewer", actorSubject: "sub-viewer" }),
    ).rejects.toMatchObject(refused);
    await expect(teams.removeMember(orgId, "mem-viewer-2", "sub-viewer")).rejects.toMatchObject(refused);

    // 2. Member without team.manage is refused on all 4 team writes targeting member or viewer.
    await expect(
      teams.createInvitation(orgId, { email: "m@example.com", role: "member", actorSubject: "sub-member" }),
    ).rejects.toMatchObject(refused);
    await expect(
      teams.createInvitation(orgId, { email: "v2@example.com", role: "viewer", actorSubject: "sub-member" }),
    ).rejects.toMatchObject(refused);
    await expect(teams.revokeInvitation(orgId, memberInv.invitation.invitationId, "sub-member")).rejects.toMatchObject(
      refused,
    );
    await expect(teams.revokeInvitation(orgId, viewerInv.invitation.invitationId, "sub-member")).rejects.toMatchObject(
      refused,
    );
    await expect(
      teams.updateMemberRoles(orgId, "mem-target-member", { role: "viewer", actorSubject: "sub-member" }),
    ).rejects.toMatchObject(refused);
    await expect(
      teams.updateMemberRoles(orgId, "mem-target-viewer", { role: "member", actorSubject: "sub-member" }),
    ).rejects.toMatchObject(refused);
    await expect(teams.removeMember(orgId, "mem-target-member", "sub-member")).rejects.toMatchObject(refused);
    await expect(teams.removeMember(orgId, "mem-target-viewer", "sub-member")).rejects.toMatchObject(refused);

    // 3. Non-member actorSubject is refused on all 4 team writes.
    await expect(
      teams.createInvitation(orgId, { email: "x@example.com", role: "viewer", actorSubject: "sub-outsider" }),
    ).rejects.toMatchObject(refused);
    await expect(
      teams.revokeInvitation(orgId, viewerInv.invitation.invitationId, "sub-outsider"),
    ).rejects.toMatchObject(refused);
    await expect(
      teams.updateMemberRoles(orgId, "mem-target-viewer", { role: "viewer", actorSubject: "sub-outsider" }),
    ).rejects.toMatchObject(refused);
    await expect(teams.removeMember(orgId, "mem-target-viewer", "sub-outsider")).rejects.toMatchObject(refused);

    // 4. Member WITH team.manage is allowed on member/viewer, refused on administrator.
    const mgrViewerInv = await teams.createInvitation(orgId, {
      email: "mgr-v@example.com",
      role: "viewer",
      actorSubject: "sub-mgr",
    });
    const mgrMemberInv = await teams.createInvitation(orgId, {
      email: "mgr-m@example.com",
      role: "member",
      actorSubject: "sub-mgr",
    });
    await teams.revokeInvitation(orgId, mgrViewerInv.invitation.invitationId, "sub-mgr");
    await teams.revokeInvitation(orgId, mgrMemberInv.invitation.invitationId, "sub-mgr");
    await teams.updateMemberRoles(orgId, "mem-target-viewer", { role: "member", actorSubject: "sub-mgr" });
    await teams.updateMemberRoles(orgId, "mem-target-member", { role: "viewer", actorSubject: "sub-mgr" });
    await teams.removeMember(orgId, "mem-target-viewer", "sub-mgr");
    await teams.removeMember(orgId, "mem-target-member", "sub-mgr");

    await expect(
      teams.createInvitation(orgId, { email: "escalate@example.com", role: "administrator", actorSubject: "sub-mgr" }),
    ).rejects.toMatchObject(refused);
    await expect(teams.revokeInvitation(orgId, adminInv.invitation.invitationId, "sub-mgr")).rejects.toMatchObject(
      refused,
    );
    await expect(
      teams.updateMemberRoles(orgId, "mem-viewer-2", { role: "administrator", actorSubject: "sub-mgr" }),
    ).rejects.toMatchObject(refused);
    await expect(
      teams.updateMemberRoles(orgId, "mem-admin-2", { role: "member", actorSubject: "sub-mgr" }),
    ).rejects.toMatchObject(refused);
    await expect(teams.removeMember(orgId, "mem-admin-2", "sub-mgr")).rejects.toMatchObject(refused);

    // 5. Administrator is allowed on all team writes, including targeting another administrator.
    const adminCreated = await teams.createInvitation(orgId, {
      email: "new-admin@example.com",
      role: "administrator",
      actorSubject: "sub-admin",
    });
    await teams.revokeInvitation(orgId, adminCreated.invitation.invitationId, "sub-admin");
    await teams.revokeInvitation(orgId, adminInv.invitation.invitationId, "sub-admin");
    await teams.updateMemberRoles(orgId, "mem-admin-2", { role: "member", actorSubject: "sub-admin" });
    await teams.updateMemberRoles(orgId, "mem-admin-2", { role: "administrator", actorSubject: "sub-admin" });
    await teams.removeMember(orgId, "mem-admin-2", "sub-admin");
  });

  it("keeps a plan that an organisation is on, and rotates the job signing secret", async () => {
    const { entitlements, jobs } = clientOf(new FakeCustd()).app;
    await entitlements.upsertPlan("pro", { name: "Pro", features: [], limits: {} });
    await entitlements.upsertOrgPlan("org-1", { planKey: "pro" });
    await expect(entitlements.deletePlan("pro")).rejects.toMatchObject({ status: 409, code: "plan_in_use" });

    const before = await jobs.signingSecret();
    expect(before.previousSigningSecret).toBeUndefined();
    expect(before.previousSigningSecretExpiresAt).toBeUndefined();

    const rotated = await jobs.rotateSigningSecret();
    expect(rotated.signingSecret).not.toBe(before.signingSecret);
    expect(rotated.previousSigningSecret).toBe(before.signingSecret);
    expect(rotated.previousSigningSecretExpiresAt).toBeDefined();
    const expiresMs = Date.parse(rotated.previousSigningSecretExpiresAt ?? "");
    const remainingMs = expiresMs - Date.now();
    expect(remainingMs).toBeGreaterThan(23 * 60 * 60 * 1000);
    expect(remainingMs).toBeLessThan(25 * 60 * 60 * 1000);
    expect(await jobs.signingSecret()).toEqual(rotated);
  });

  it("refuses a search document that does not say who may see it", async () => {
    const { search } = clientOf(new FakeCustd()).app;
    const document = { docId: "d1", entityType: "note", title: "Plan", body: "Text", requiredPermissions: undefined };
    const refused = search.indexDocuments("org-1", { documents: [document as never] });
    await expect(refused).rejects.toMatchObject({ status: 422, code: "search_permissions_required" });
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
