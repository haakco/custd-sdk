import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_EVENT_OUTCOMES, HOSTED_APP_STATUSES, startHostedApp } from "../hosted-app.js";
import { CustdClient } from "../index.js";
import { FAKE_CUSTD_UNSUPPORTED_ROUTE_CODE, FakeCustd, signInWithFake } from "../testing.js";

type FakeTranscriptFixture = {
  environmentId: string;
  appSlug: string;
  organisationId: string;
  principalId: string;
  transcripts: {
    jwks: {
      request: { method: string; path: string };
      response: { status: number; keyType: string; keyUse: string };
    };
    unsupportedRoute: {
      request: { method: string; path: string };
      response: { status: number; expectedCode: string; expectedDetailContains: string[] };
    };
  };
};

const transcriptFixture: FakeTranscriptFixture = JSON.parse(
  readFileSync(new URL("../../../contract-fixtures/fake-custd-transcripts.json", import.meta.url), "utf8"),
);

describe("FakeCustd hosted app", () => {
  it("starts a hosted app and signs a user in through the real PKCE flow", async () => {
    const fake = new FakeCustd();
    const start = await startHostedApp(fake.hostedAppOptions());
    if (start.status !== HOSTED_APP_STATUSES.ready) throw start.error;
    expect(start.app.problems).toEqual([]);
    const signIn = start.app.signIn;
    if (!signIn) throw new Error("sign-in did not start");

    const session = await signInWithFake(fake, signIn, "alice");
    expect(session.accessToken).toBe("alice");
  });

  it("starts tracking and error capture as recorders, with nothing sent and no page hooks", async () => {
    const fake = new FakeCustd();
    const start = await startHostedApp(fake.hostedAppOptions());
    if (start.status !== HOSTED_APP_STATUSES.ready) throw start.error;

    const outcome = await start.app.trackAppEvent("task-done", { tasks: 3 });
    const captured = await start.app.errorCapture?.captureException({ error: new TypeError("x"), mode: "handled" });
    start.app.stop();

    expect(start.app.problems).toEqual([]);
    expect(outcome).toBe(APP_EVENT_OUTCOMES.tracked);
    expect(captured?.outcome).toBe("accepted");
    expect(fake.trackedEvents).toEqual([{ eventTypeSlug: "task-done", payload: { tasks: 3 } }]);
    expect(fake.capturedErrors).toEqual([{ exceptionType: "TypeError", mode: "handled" }]);
    expect(await start.app.trackAppEvent("task-done", { tasks: 4 })).toBe(APP_EVENT_OUTCOMES.trackingOff);
  });

  it("answers 404 with structured unsupported_fake_route error for unknown routes", () => {
    const fake = new FakeCustd();
    const { request, response } = transcriptFixture.transcripts.unsupportedRoute;
    const answer = fake.handle({
      method: request.method,
      url: `${fake.origin}${request.path}`,
      headers: {},
      body: null,
    });
    expect(answer.status).toBe(response.status);
    const parsed = JSON.parse(answer.body ?? "{}") as {
      code?: string;
      detail?: string;
      method?: string;
      path?: string;
    };
    expect(parsed.code).toBe(FAKE_CUSTD_UNSUPPORTED_ROUTE_CODE);
    expect(parsed.code).toBe(response.expectedCode);
    expect(parsed.method).toBe(request.method);
    expect(parsed.path).toBe(request.path);
    for (const needle of response.expectedDetailContains) {
      expect(parsed.detail).toContain(needle);
    }
  });
});

describe("FakeCustd server-side app APIs against contract transcripts", () => {
  it("supports RS256 JWKS + mintToken, authority checks, files, notifications, realtime, audit, and usage", async () => {
    const fake = new FakeCustd({
      environmentId: transcriptFixture.environmentId,
      audience: "meridian-api",
    });

    const client = CustdClient.fromEnvironment(
      {
        CUSTD_API_URL: fake.origin,
        CUSTD_TOKEN_URL: `${fake.origin}/oauth/token`,
        CUSTD_API_AUDIENCE: "custd-api",
        CUSTD_APP_CLIENT_ID: "app-client-1",
        CUSTD_APP_CLIENT_SECRET: "app-secret-1",
        CUSTD_ENVIRONMENT_ID: transcriptFixture.environmentId,
        CUSTD_ISSUER: fake.origin,
        CUSTD_APPLICATION_AUDIENCE: "meridian-api",
      },
      { fetch: fake.fetch },
    );

    // 1. JWKS & real RS256 verification.
    const jwksRes = await fake.fetch(`${fake.origin}${transcriptFixture.transcripts.jwks.request.path}`);
    expect(jwksRes.status).toBe(transcriptFixture.transcripts.jwks.response.status);
    const jwksBody = (await jwksRes.json()) as { keys: Array<{ kty: string; use: string }> };
    expect(jwksBody.keys[0].kty).toBe(transcriptFixture.transcripts.jwks.response.keyType);
    expect(jwksBody.keys[0].use).toBe(transcriptFixture.transcripts.jwks.response.keyUse);

    const token = fake.mintToken({
      subject: transcriptFixture.principalId,
      organisationId: transcriptFixture.organisationId,
      role: "clinician",
      roles: ["clinician", "reviewer"],
      permissions: ["records.read", "records.write"],
    });
    const principal = await client.app.verifier().verify(token);
    expect(principal.subject).toBe(transcriptFixture.principalId);
    expect(principal.organisationId).toBe(transcriptFixture.organisationId);
    expect(principal.permissions).toEqual(["records.read", "records.write"]);

    // 2. Authority checks.
    expect(await client.app.authority.checkToken({ accessToken: token })).toEqual({
      authorized: true,
      reason: "authorized",
    });
    expect(
      await client.app.authority.checkEnvironmentPrincipal({
        organisationId: transcriptFixture.organisationId,
        principalId: transcriptFixture.principalId,
      }),
    ).toEqual({ authorized: true, reason: "authorized" });

    fake.revokeToken(token, "authority_withdrawn");
    expect(await client.app.authority.checkToken({ accessToken: token })).toEqual({
      authorized: false,
      reason: "authority_withdrawn",
    });

    const suspendedId = "0190f1a2-0000-7000-8000-000000000002";
    fake.revokePrincipal(transcriptFixture.organisationId, suspendedId, "suspended");
    expect(
      await client.app.authority.checkEnvironmentPrincipal({
        organisationId: transcriptFixture.organisationId,
        principalId: suspendedId,
      }),
    ).toEqual({ authorized: false, reason: "suspended" });

    // 3. Files: upload, get, list, grant, download, delete.
    const payloadBytes = new TextEncoder().encode("%PDF-1.7 fake content");
    const uploaded = await client.app.files.uploadFile(transcriptFixture.organisationId, payloadBytes, {
      profile: "document",
      filename: "intake.pdf",
      declaredContentType: "application/pdf",
      idempotencyKey: "upload-1",
    });
    expect(uploaded.originalFilename).toBe("intake.pdf");
    expect(uploaded.byteSize).toBe(payloadBytes.byteLength);

    const fetched = await client.app.files.getFile(transcriptFixture.organisationId, uploaded.fileId);
    expect(fetched.fileId).toBe(uploaded.fileId);

    const listed = await client.app.files.listFiles(transcriptFixture.organisationId);
    expect(listed.total).toBe(1);

    const grant = await client.app.files.createDownloadGrant(transcriptFixture.organisationId, uploaded.fileId, {
      disposition: "attachment",
      ttlSeconds: 300,
    });
    const downloaded = await client.app.files.downloadFile(grant.grantToken);
    expect(new TextDecoder().decode(downloaded)).toBe("%PDF-1.7 fake content");

    await client.app.files.deleteFile(transcriptFixture.organisationId, uploaded.fileId);
    expect((await client.app.files.listFiles(transcriptFixture.organisationId)).total).toBe(0);

    // 4. Notifications: send email (scheduled), send SMS (sent), delivery status, captured-messages, cancel.
    const emailRes = await client.app.notifications.sendAppNotification(transcriptFixture.environmentId, {
      templateKey: "appointment_reminder",
      recipientEmail: "patient@example.com",
      variables: { title: "Checkup", when: "09:00" },
      sourceKey: "appt-email-1",
      scheduledAt: "2026-12-20T09:00:00Z",
    });
    expect(emailRes.channel).toBe("email");
    expect(emailRes.state).toBe("scheduled");

    const smsRes = await client.app.notifications.sendAppNotification(transcriptFixture.environmentId, {
      templateKey: "sms_otp",
      recipientPhone: "+27820000001",
      variables: { code: "123456" },
      sourceKey: "otp-sms-1",
    });
    expect(smsRes.channel).toBe("sms");
    expect(smsRes.state).toBe("sent");

    const deliveryStatus = await client.app.notifications.getAppNotificationStatus(
      transcriptFixture.environmentId,
      "appt-email-1",
    );
    expect(deliveryStatus.state).toBe("scheduled");
    expect(deliveryStatus.environmentId).toBe(transcriptFixture.environmentId);

    const captured = await client.app.notifications.listCapturedMessages(transcriptFixture.environmentId);
    expect(captured.messages).toHaveLength(2);

    const cancelled = await client.app.notifications.cancelAppNotification(transcriptFixture.environmentId, {
      sourceKey: "appt-email-1",
    });
    expect(cancelled.state).toBe("cancelled");
    expect(fake.sentNotifications).toHaveLength(2);

    // 5. Realtime: publish, grant, status.
    const pub = await client.app.realtime.publishChanges(transcriptFixture.environmentId, {
      changes: [{ channel: "run.42", revision: 1 }],
    });
    expect(pub.accepted).toBe(1);
    const rtGrant = await client.app.realtime.createGrant(transcriptFixture.environmentId, {
      channels: ["run.42"],
      ttlSeconds: 300,
    });
    expect(rtGrant.token).toBeTruthy();
    const rtStatus = await client.app.realtime.getStatus(transcriptFixture.environmentId);
    expect(rtStatus.state).toBe("live");
    expect(rtStatus.accepted.lastHour).toBe(1);

    // 6. Audit & usage (environment-keyed).
    const auditRes = await client.app.audit.recordEnvironmentEvents({
      events: [
        {
          eventId: "evt-1",
          action: "record.read",
          resourceType: "patient_record",
          outcome: "success",
          occurredAt: new Date().toISOString(),
        },
      ],
    });
    expect(auditRes).toEqual({ recorded: 1, duplicates: 0 });
    const usageRes = await client.app.usage.recordEnvironment({
      facts: [
        {
          sequence: 1,
          meter: "records_processed",
          unit: "count",
          quantity: 5,
          occurredAt: new Date().toISOString(),
        },
      ],
    });
    expect(usageRes).toEqual({ recorded: 1, duplicates: 0 });
    expect(fake.auditEvents).toHaveLength(1);
    expect(fake.usageFacts).toHaveLength(1);
  });
});
