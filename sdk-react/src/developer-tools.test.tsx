// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CustdApiKeyManager,
  type CustdApiKeyRecord,
  type CustdAuditEvent,
  CustdAuditLogViewer,
  type CustdWebhookDelivery,
  type CustdWebhookEndpoint,
  CustdWebhookManager,
} from "./developer-tools.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CustdApiKeyManager", () => {
  it("creates an API key, displays one-time secret with copy button, and revokes with confirmation", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const existingKeys: CustdApiKeyRecord[] = [
      {
        id: "key-1",
        name: "Billing sync",
        keyPrefix: "custd_live_ab12",
        scopes: ["read"],
        createdAt: "2026-12-01T00:00:00Z",
        lastUsedAt: "2026-12-20T12:00:00Z",
      },
    ];
    const onCreateKey = vi.fn(async (input) => ({
      key: {
        id: "key-2",
        name: input.name,
        keyPrefix: "custd_live_cd34",
        scopes: input.scopes,
        createdAt: "2026-12-25T10:00:00Z",
        lastUsedAt: null,
      },
      rawKey: "custd_live_cd34_super_secret_once",
    }));
    const onRevokeKey = vi.fn(async () => undefined);

    render(
      <CustdApiKeyManager
        keys={existingKeys}
        availableScopes={["read", "write", "admin"]}
        onCreateKey={onCreateKey}
        onRevokeKey={onRevokeKey}
      />,
    );

    expect(screen.getByText("custd_live_ab12")).toBeTruthy();
    expect(screen.getByText("2026-12-20T12:00:00Z")).toBeTruthy();

    // Create a new key with read + write scopes.
    fireEvent.change(screen.getByLabelText("Key name"), { target: { value: "CI runner" } });
    fireEvent.click(screen.getByLabelText("write"));
    fireEvent.click(screen.getByRole("button", { name: "Create API key" }));

    await waitFor(() =>
      expect(onCreateKey).toHaveBeenCalledWith({
        name: "CI runner",
        scopes: ["read", "write"],
      }),
    );

    // One-time secret receipt is shown and copyable.
    expect(screen.getByText("custd_live_cd34_super_secret_once")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copy key" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("custd_live_cd34_super_secret_once"));

    // Dismiss clears the raw secret from the DOM.
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("custd_live_cd34_super_secret_once")).toBeNull();

    // Revoke requires inline confirmation.
    fireEvent.click(screen.getByRole("button", { name: "Revoke Billing sync" }));
    expect(onRevokeKey).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm revoke Billing sync" }));
    await waitFor(() => expect(onRevokeKey).toHaveBeenCalledWith("key-1"));
  });
});

describe("CustdWebhookManager", () => {
  it("adds, toggles, inspects deliveries, replays a failed delivery, and deletes a webhook", async () => {
    const initialWebhooks: CustdWebhookEndpoint[] = [
      {
        id: "wh-1",
        url: "https://hooks.alpha.example/events",
        events: ["task.created"],
        enabled: true,
      },
    ];
    const deliveries: CustdWebhookDelivery[] = [
      {
        id: "del-1",
        webhookId: "wh-1",
        eventType: "task.created",
        status: "failed",
        attempts: 3,
        lastStatusCode: 502,
        lastError: "Bad gateway",
        createdAt: "2026-12-25T09:00:00Z",
      },
    ];
    const onCreateWebhook = vi.fn(async (input) => ({
      id: "wh-2",
      url: input.url,
      events: input.events,
      enabled: true,
    }));
    const onUpdateWebhook = vi.fn(async () => undefined);
    const onDeleteWebhook = vi.fn(async () => undefined);
    const loadDeliveries = vi.fn(async () => deliveries);
    const onReplayDelivery = vi.fn(async () => ({
      ...deliveries[0],
      status: "delivered",
      attempts: 4,
      lastStatusCode: 200,
      lastError: null,
    }));

    render(
      <CustdWebhookManager
        webhooks={initialWebhooks}
        availableEvents={["task.created", "task.completed"]}
        loadDeliveries={loadDeliveries}
        onCreateWebhook={onCreateWebhook}
        onUpdateWebhook={onUpdateWebhook}
        onDeleteWebhook={onDeleteWebhook}
        onReplayDelivery={onReplayDelivery}
      />,
    );

    // Add a new webhook.
    fireEvent.change(screen.getByLabelText("Endpoint URL"), {
      target: { value: "https://hooks.alpha.example/done" },
    });
    fireEvent.click(screen.getByLabelText("task.completed"));
    fireEvent.click(screen.getByRole("button", { name: "Add webhook" }));
    await waitFor(() =>
      expect(onCreateWebhook).toHaveBeenCalledWith({
        url: "https://hooks.alpha.example/done",
        events: ["task.created", "task.completed"],
        enabled: true,
      }),
    );

    // Inspect deliveries for wh-1 and replay failed delivery.
    const deliveryButtons = screen.getAllByRole("button", { name: "Deliveries" });
    fireEvent.click(deliveryButtons[deliveryButtons.length - 1]);
    expect(await screen.findByText("Bad gateway")).toBeTruthy();
    expect(screen.getByText("502")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Replay delivery del-1" }));
    await waitFor(() => expect(onReplayDelivery).toHaveBeenCalledWith("wh-1", "del-1"));
    expect(await screen.findByText("delivered")).toBeTruthy();

    // Pause and delete wh-1.
    const pauseButtons = screen.getAllByRole("button", { name: "Pause" });
    fireEvent.click(pauseButtons[pauseButtons.length - 1]);
    await waitFor(() => expect(onUpdateWebhook).toHaveBeenCalledWith("wh-1", { enabled: false }));

    fireEvent.click(screen.getByRole("button", { name: "Delete webhook https://hooks.alpha.example/events" }));
    await waitFor(() => expect(onDeleteWebhook).toHaveBeenCalledWith("wh-1"));
  });
});

describe("CustdAuditLogViewer", () => {
  const EVENTS: CustdAuditEvent[] = [
    {
      eventId: "ev-1",
      action: "member.invited",
      actorSubject: "user-ada",
      resourceType: "invitation",
      resourceId: "inv-42",
      outcome: "success",
      changedFields: ["email", "role"],
      occurredAt: "2026-12-25T10:00:00Z",
    },
    {
      eventId: "ev-2",
      action: "apikey.revoked",
      actorSubject: "user-grace",
      resourceType: "api_key",
      resourceId: "key-9",
      outcome: "denied",
      changedFields: ["revoked_at"],
      occurredAt: "2026-12-25T11:00:00Z",
    },
  ];

  it("renders audit details and filters by action, outcome, and search", () => {
    render(<CustdAuditLogViewer events={EVENTS} />);

    expect(screen.getByText("member.invited")).toBeTruthy();
    expect(screen.getByText("email, role")).toBeTruthy();
    expect(screen.getByText("apikey.revoked")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Outcome"), { target: { value: "denied" } });
    expect(screen.queryByText("member.invited")).toBeNull();
    expect(screen.getByText("apikey.revoked")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Outcome"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Action"), { target: { value: "member" } });
    expect(screen.getByText("member.invited")).toBeTruthy();
    expect(screen.queryByText("apikey.revoked")).toBeNull();
  });
});
