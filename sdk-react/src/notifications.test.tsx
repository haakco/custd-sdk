// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type CustdInboxNotification,
  CustdNotificationInbox,
  CustdNotificationPreferences,
  type CustdNotificationPreferencesData,
} from "./notifications.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SAMPLE_ITEMS: CustdInboxNotification[] = [
  {
    id: "n-1",
    title: "Task assigned",
    body: "Ada assigned Review checklist to you.",
    createdAt: "2026-12-25T10:00:00Z",
    actionUrl: "/tasks/task-1",
    urgent: true,
  },
  {
    id: "n-2",
    title: "Invoice ready",
    body: "December invoice is available.",
    createdAt: "2026-12-24T09:00:00Z",
    actionUrl: "javascript:alert(1)",
  },
];

describe("CustdNotificationInbox", () => {
  it("shows unread badge, marks one and all read, and returns focus to bell on Escape", async () => {
    const onMarkRead = vi.fn(async () => undefined);
    const onMarkAllRead = vi.fn(async () => undefined);

    render(
      <CustdNotificationInbox
        items={SAMPLE_ITEMS}
        unreadCount={2}
        onMarkRead={onMarkRead}
        onMarkAllRead={onMarkAllRead}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Notifications (2 unread)" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).toContain("2");

    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Task assigned")).toBeTruthy();

    // Safe relative URL rendered; javascript: URL ignored.
    const links = screen.getAllByRole("link", { name: "Open details" });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/tasks/task-1");

    // Mark single item read.
    fireEvent.click(screen.getByRole("button", { name: 'Mark "Task assigned" as read' }));
    await waitFor(() => expect(onMarkRead).toHaveBeenCalledWith("n-1"));
    expect(screen.getByRole("button", { name: "Notifications (1 unread)" })).toBeTruthy();

    // Mark all remaining read.
    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(onMarkAllRead).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();

    // Escape closes panel and restores focus to bell button.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });

  it("displays empty state and error recovery retry", async () => {
    let attempts = 0;
    const loadInbox = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("Inbox unavailable");
      return { items: [], unreadCount: 0 };
    });

    render(<CustdNotificationInbox loadInbox={loadInbox} />);
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("You are all caught up.")).toBeTruthy();
  });
});

describe("CustdNotificationPreferences", () => {
  it("toggles channels and quiet hours and saves timezone and locale", async () => {
    const initial: CustdNotificationPreferencesData = {
      channelPrefs: { in_app: true, email: true, sms: false },
      quietHoursEnabled: false,
      quietHoursStart: "22:00",
      quietHoursEnd: "07:00",
      timezone: "UTC",
      locale: "en-US",
    };
    const onSave = vi.fn(async (next: CustdNotificationPreferencesData) => next);

    render(<CustdNotificationPreferences preferences={initial} onSave={onSave} />);

    fireEvent.click(screen.getByLabelText(/SMS notifications/i));
    fireEvent.click(screen.getByLabelText(/Email notifications/i));

    const startInput = screen.getByLabelText("Quiet hours start") as HTMLInputElement;
    expect(startInput.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Enable quiet hours"));
    expect(startInput.disabled).toBe(false);

    fireEvent.change(startInput, { target: { value: "21:30" } });
    fireEvent.change(screen.getByLabelText("Quiet hours end"), { target: { value: "06:30" } });
    fireEvent.change(screen.getByLabelText("Timezone"), { target: { value: "Africa/Johannesburg" } });
    fireEvent.change(screen.getByLabelText("Locale"), { target: { value: "en-ZA" } });

    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        channelPrefs: { in_app: true, email: false, sms: true },
        quietHoursEnabled: true,
        quietHoursStart: "21:30",
        quietHoursEnd: "06:30",
        timezone: "Africa/Johannesburg",
        locale: "en-ZA",
      }),
    );
    expect(screen.getByRole("status").textContent).toContain("saved");
  });
});
