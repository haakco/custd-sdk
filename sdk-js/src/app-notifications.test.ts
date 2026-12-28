import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type {
  AppNotificationDeliveryStatus,
  AppNotificationTemplate,
  AppSmsProviderView,
  CancelAppNotificationRequest,
  CancelAppNotificationResult,
  CreateAppNotificationTemplateRequest,
  ListAppNotificationTemplatesResponse,
  PreviewAppNotificationTemplateRequest,
  RenderedAppNotificationTemplate,
  SendAppNotificationRequest,
  SendAppNotificationResult,
  UpsertAppSmsProviderRequest,
} from "./app-notifications";
import { CustdClient } from "./index";

type AppNotificationsFixture = {
  createTemplateRequest: CreateAppNotificationTemplateRequest;
  template: AppNotificationTemplate;
  listTemplatesResponse: ListAppNotificationTemplatesResponse;
  previewRequest: PreviewAppNotificationTemplateRequest;
  previewResponse: RenderedAppNotificationTemplate;
  upsertSMSProviderRequest: UpsertAppSmsProviderRequest;
  smsProviderView: AppSmsProviderView;
  sendRequest: SendAppNotificationRequest;
  sendResult: SendAppNotificationResult;
  cancelRequest: CancelAppNotificationRequest;
  cancelResult: CancelAppNotificationResult;
  deliveryStatus: AppNotificationDeliveryStatus;
};

const fixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/app-notifications.json", import.meta.url), "utf8"),
) as AppNotificationsFixture;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("AppNotificationsClient", () => {
  it("calls all 11 operations on /v1/notifications/environments/{environmentId}/* at the server root", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(fixture.template, 201))
      .mockResolvedValueOnce(jsonResponse({ templates: null }, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.template, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.template, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.previewResponse, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.previewResponse, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.smsProviderView, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.smsProviderView, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.sendResult, 202))
      .mockResolvedValueOnce(jsonResponse(fixture.cancelResult, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.deliveryStatus, 200));

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "app-server-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    expect(await client.appNotifications.createAppNotificationTemplate("env-1", fixture.createTemplateRequest)).toEqual(
      fixture.template,
    );
    expect((await client.appNotifications.listAppNotificationTemplates("env-1")).templates).toEqual([]);
    expect(await client.appNotifications.getAppNotificationTemplate("env-1", "appointment_reminder", 1)).toEqual(
      fixture.template,
    );
    expect(await client.appNotifications.getAppNotificationTemplateVersion("env-1", "appointment_reminder", 1)).toEqual(
      fixture.template,
    );
    expect(await client.appNotifications.previewAppNotificationTemplate("env-1", fixture.previewRequest)).toEqual(
      fixture.previewResponse,
    );
    expect(
      await client.appNotifications.previewAppNotificationTemplateByKey(
        "env-1",
        "appointment_reminder",
        fixture.previewRequest,
      ),
    ).toEqual(fixture.previewResponse);
    expect(await client.appNotifications.getAppSmsProvider("env-1")).toEqual(fixture.smsProviderView);
    expect(await client.appNotifications.upsertAppSmsProvider("env-1", fixture.upsertSMSProviderRequest)).toEqual(
      fixture.smsProviderView,
    );
    expect(await client.appNotifications.sendAppNotification("env-1", fixture.sendRequest)).toEqual(fixture.sendResult);
    expect(await client.appNotifications.cancelAppNotification("env-1", fixture.cancelRequest)).toEqual(
      fixture.cancelResult,
    );
    expect(await client.appNotifications.getAppNotificationStatus("env-1", "appt-123-24h")).toEqual(
      fixture.deliveryStatus,
    );

    const calls = fetchImpl.mock.calls.map(([url, init]) => [String(url), (init as RequestInit).method]);
    expect(calls).toEqual([
      ["http://localhost:8080/v1/notifications/environments/env-1/templates", "POST"],
      ["http://localhost:8080/v1/notifications/environments/env-1/templates", "GET"],
      ["http://localhost:8080/v1/notifications/environments/env-1/templates/appointment_reminder?version=1", "GET"],
      ["http://localhost:8080/v1/notifications/environments/env-1/templates/appointment_reminder/versions/1", "GET"],
      ["http://localhost:8080/v1/notifications/environments/env-1/preview", "POST"],
      ["http://localhost:8080/v1/notifications/environments/env-1/templates/appointment_reminder/preview", "POST"],
      ["http://localhost:8080/v1/notifications/environments/env-1/sms-provider", "GET"],
      ["http://localhost:8080/v1/notifications/environments/env-1/sms-provider", "PUT"],
      ["http://localhost:8080/v1/notifications/environments/env-1/send", "POST"],
      ["http://localhost:8080/v1/notifications/environments/env-1/cancel", "POST"],
      ["http://localhost:8080/v1/notifications/environments/env-1/deliveries/appt-123-24h", "GET"],
    ]);
    for (const [url] of calls) {
      expect(url).not.toContain("/api/v1/v1/");
    }
  });

  it("decodes dual-key durable job signing secret responses", async () => {
    const dualKeyResponse = {
      signingSecret: "jobsec_current",
      previousSigningSecret: "jobsec_previous",
      previousSigningSecretExpiresAt: "2026-12-29T10:00:00Z",
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(dualKeyResponse, 200))
      .mockResolvedValueOnce(jsonResponse(dualKeyResponse, 200));
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "app-server-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    const fetched = await client.appNotifications.getDurableJobSigningSecret("env-1");
    expect(fetched.signingSecret).toBe("jobsec_current");
    expect(fetched.previousSigningSecret).toBe("jobsec_previous");
    expect(fetched.previousSigningSecretExpiresAt).toBe("2026-12-29T10:00:00Z");

    const rotated = await client.appNotifications.rotateDurableJobSigningSecret("env-1");
    expect(rotated).toEqual(dualKeyResponse);
  });
});
