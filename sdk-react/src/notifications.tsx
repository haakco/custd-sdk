import { type FormEvent, useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  type AppEndpointOptions,
  fetchAppJson,
  formatComponentError,
  isSafeActionUrl,
  usePopoverDismissal,
} from "./app-endpoint.js";

export type CustdInboxNotification = {
  id: string;
  title: string;
  body: string;
  eventKey?: string;
  actionUrl?: string;
  urgent?: boolean;
  readAt?: string | null;
  archivedAt?: string | null;
  createdAt: string;
  metadata?: Record<string, unknown>;
};

export type CustdInboxPage = {
  items: CustdInboxNotification[];
  unreadCount: number;
};

export type CustdNotificationChannelOption = {
  key: string;
  label: string;
  description?: string;
};

export const CUSTD_DEFAULT_NOTIFICATION_CHANNELS: readonly CustdNotificationChannelOption[] = [
  { key: "in_app", label: "In-app notifications", description: "Show alerts in the notification inbox." },
  { key: "email", label: "Email notifications", description: "Send updates to your email address." },
  { key: "sms", label: "SMS notifications", description: "Send urgent updates by text message." },
];

export type CustdNotificationPreferencesData = {
  channelPrefs: Record<string, boolean>;
  quietHoursEnabled: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  timezone: string;
  locale: string;
  updatedAt?: string;
};

export type CustdNotificationInboxHandlers = {
  loadInbox: () => Promise<CustdInboxPage>;
  markRead: (notificationId: string) => Promise<void>;
  markAllRead: () => Promise<void>;
};

export function createNotificationInboxHandlers(
  baseEndpoint = "/api/custd/notifications/inbox",
  options?: AppEndpointOptions,
): CustdNotificationInboxHandlers {
  const base = baseEndpoint.replace(/\/$/, "");
  return {
    loadInbox: () => fetchAppJson<CustdInboxPage>(base, { method: "GET" }, options),
    markRead: (notificationId) =>
      fetchAppJson<void>(`${base}/${encodeURIComponent(notificationId)}/read`, { method: "POST" }, options),
    markAllRead: () => fetchAppJson<void>(`${base}/read-all`, { method: "POST" }, options),
  };
}

export type CustdNotificationInboxProps = {
  items?: CustdInboxNotification[];
  unreadCount?: number;
  loadInbox?: () => Promise<CustdInboxPage>;
  endpoint?: string;
  endpointOptions?: AppEndpointOptions;
  onMarkRead?: (notificationId: string) => Promise<void>;
  onMarkAllRead?: () => Promise<void>;
  label?: string;
  emptyLabel?: string;
  className?: string;
};

function computeUnreadCount(items: CustdInboxNotification[]): number {
  return items.filter((item) => !item.readAt).length;
}

export function CustdNotificationInbox({
  items: providedItems,
  unreadCount: providedUnreadCount,
  loadInbox,
  endpoint = "/api/custd/notifications/inbox",
  endpointOptions,
  onMarkRead,
  onMarkAllRead,
  label = "Notifications",
  emptyLabel = "You are all caught up.",
  className,
}: CustdNotificationInboxProps) {
  const defaultHandlers = useMemo(
    () => createNotificationInboxHandlers(endpoint, endpointOptions),
    [endpoint, endpointOptions],
  );
  const [items, setItems] = useState<CustdInboxNotification[]>(providedItems ?? []);
  const [unreadCount, setUnreadCount] = useState<number>(
    providedUnreadCount ?? (providedItems ? computeUnreadCount(providedItems) : 0),
  );
  const [open, setOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(providedItems === undefined);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  const { root, trigger } = usePopoverDismissal(open, close);

  useEffect(() => {
    if (providedItems !== undefined) {
      setItems(providedItems);
      setUnreadCount(providedUnreadCount ?? computeUnreadCount(providedItems));
      setLoading(false);
    }
  }, [providedItems, providedUnreadCount]);

  const refresh = useCallback(async () => {
    if (providedItems !== undefined && !loadInbox) return;
    setLoading(true);
    setError(null);
    try {
      const page = await (loadInbox ?? defaultHandlers.loadInbox)();
      setItems(page.items);
      setUnreadCount(page.unreadCount);
    } catch (err) {
      setError(formatComponentError(err, "Unable to load notifications."));
    } finally {
      setLoading(false);
    }
  }, [providedItems, loadInbox, defaultHandlers]);

  useEffect(() => {
    if (providedItems !== undefined) return;
    void refresh();
  }, [providedItems, refresh]);

  async function handleMarkRead(notification: CustdInboxNotification) {
    if (notification.readAt) return;
    setBusyId(notification.id);
    setError(null);
    try {
      await (onMarkRead ?? defaultHandlers.markRead)(notification.id);
      const now = new Date().toISOString();
      setItems((prev) => prev.map((item) => (item.id === notification.id ? { ...item, readAt: now } : item)));
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (err) {
      setError(formatComponentError(err, "Unable to mark notification as read."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;
    setBusyId("__all__");
    setError(null);
    try {
      await (onMarkAllRead ?? defaultHandlers.markAllRead)();
      const now = new Date().toISOString();
      setItems((prev) => prev.map((item) => (item.readAt ? item : { ...item, readAt: now })));
      setUnreadCount(0);
    } catch (err) {
      setError(formatComponentError(err, "Unable to mark all notifications as read."));
    } finally {
      setBusyId(null);
    }
  }

  const triggerLabel = unreadCount > 0 ? `${label} (${unreadCount} unread)` : label;

  return (
    <div ref={root} className={className} data-custd-notification-inbox="">
      <button
        ref={trigger}
        type="button"
        data-custd-inbox-trigger=""
        aria-label={triggerLabel}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span data-custd-unread-badge="" aria-hidden="true">
            {unreadCount}
          </span>
        )}
      </button>

      <section
        id={panelId}
        aria-label={label}
        data-custd-inbox-panel=""
        aria-busy={loading || undefined}
        hidden={!open}
      >
        <header data-custd-header="">
          <h2>{label}</h2>
          <button
            type="button"
            data-custd-button="ghost"
            disabled={unreadCount === 0 || busyId !== null}
            onClick={() => void handleMarkAllRead()}
          >
            Mark all read
          </button>
        </header>

        {error && (
          <div role="alert" data-custd-alert="error">
            <span>{error}</span>
            {providedItems === undefined && (
              <button type="button" data-custd-button="ghost" onClick={() => void refresh()}>
                Retry
              </button>
            )}
          </div>
        )}

        {loading ? (
          <p role="status" data-custd-loading="">
            Loading notifications…
          </p>
        ) : items.length === 0 ? (
          <p data-custd-empty="">{emptyLabel}</p>
        ) : (
          <ul data-custd-list="">
            {items.map((item) => {
              const unread = !item.readAt;
              return (
                <li
                  key={item.id}
                  data-custd-list-item=""
                  data-unread={unread ? "true" : "false"}
                  data-urgent={item.urgent ? "true" : undefined}
                >
                  <div data-custd-item-main="">
                    <strong>{item.title}</strong>
                    <p>{item.body}</p>
                    <small data-custd-muted="">{item.createdAt}</small>
                    {isSafeActionUrl(item.actionUrl) && (
                      <a href={item.actionUrl} data-custd-link="">
                        Open details
                      </a>
                    )}
                  </div>
                  {unread && (
                    <button
                      type="button"
                      data-custd-button="ghost"
                      aria-label={`Mark "${item.title}" as read`}
                      disabled={busyId !== null}
                      onClick={() => void handleMarkRead(item)}
                    >
                      Mark read
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export type CustdNotificationPreferencesHandlers = {
  loadPreferences: () => Promise<CustdNotificationPreferencesData>;
  savePreferences: (data: CustdNotificationPreferencesData) => Promise<CustdNotificationPreferencesData>;
};

export function createNotificationPreferencesHandlers(
  endpoint = "/api/custd/notifications/preferences",
  options?: AppEndpointOptions,
): CustdNotificationPreferencesHandlers {
  return {
    loadPreferences: () => fetchAppJson<CustdNotificationPreferencesData>(endpoint, { method: "GET" }, options),
    savePreferences: (data) =>
      fetchAppJson<CustdNotificationPreferencesData>(endpoint, { method: "PUT", body: JSON.stringify(data) }, options),
  };
}

export type CustdNotificationPreferencesProps = {
  preferences?: CustdNotificationPreferencesData;
  loadPreferences?: () => Promise<CustdNotificationPreferencesData>;
  endpoint?: string;
  endpointOptions?: AppEndpointOptions;
  channels?: readonly CustdNotificationChannelOption[];
  onSave?: (
    data: CustdNotificationPreferencesData,
  ) => Promise<CustdNotificationPreferencesData | undefined> | Promise<void>;
  title?: string;
  className?: string;
};

const DEFAULT_PREFERENCES: CustdNotificationPreferencesData = {
  channelPrefs: { in_app: true, email: true, sms: false },
  quietHoursEnabled: false,
  quietHoursStart: "22:00",
  quietHoursEnd: "07:00",
  timezone: "UTC",
  locale: "en-US",
};

export function CustdNotificationPreferences({
  preferences: providedPrefs,
  loadPreferences,
  endpoint = "/api/custd/notifications/preferences",
  endpointOptions,
  channels = CUSTD_DEFAULT_NOTIFICATION_CHANNELS,
  onSave,
  title = "Notification preferences",
  className,
}: CustdNotificationPreferencesProps) {
  const defaultHandlers = useMemo(
    () => createNotificationPreferencesHandlers(endpoint, endpointOptions),
    [endpoint, endpointOptions],
  );
  const [draft, setDraft] = useState<CustdNotificationPreferencesData>(providedPrefs ?? DEFAULT_PREFERENCES);
  const [loading, setLoading] = useState<boolean>(providedPrefs === undefined);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const quietToggleId = useId();
  const quietStartId = useId();
  const quietEndId = useId();
  const timezoneId = useId();
  const localeId = useId();

  useEffect(() => {
    if (providedPrefs !== undefined) {
      setDraft(providedPrefs);
      setLoading(false);
    }
  }, [providedPrefs]);

  useEffect(() => {
    if (providedPrefs !== undefined) return;
    let active = true;
    setLoading(true);
    setError(null);
    void (loadPreferences ?? defaultHandlers.loadPreferences)()
      .then((loaded) => {
        if (!active) return;
        setDraft(loaded);
      })
      .catch((err) => {
        if (!active) return;
        setError(formatComponentError(err, "Unable to load notification preferences."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [providedPrefs, loadPreferences, defaultHandlers]);

  function toggleChannel(channelKey: string, enabled: boolean) {
    setDraft((prev) => ({
      ...prev,
      channelPrefs: { ...prev.channelPrefs, [channelKey]: enabled },
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const saved = await (onSave ?? defaultHandlers.savePreferences)(draft);
      if (saved) {
        setDraft(saved);
      }
      setStatus("Notification preferences saved.");
    } catch (err) {
      setError(formatComponentError(err, "Unable to save notification preferences."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className={className}
      data-custd-panel=""
      data-custd-notification-preferences=""
      aria-busy={loading || saving || undefined}
    >
      <header data-custd-header="">
        <h2>{title}</h2>
      </header>

      {error && (
        <p role="alert" data-custd-alert="error">
          {error}
        </p>
      )}
      {status && (
        <p role="status" data-custd-alert="status">
          {status}
        </p>
      )}

      {loading ? (
        <p role="status" data-custd-loading="">
          Loading preferences…
        </p>
      ) : (
        <form data-custd-form="stacked" onSubmit={(event) => void handleSubmit(event)}>
          <fieldset data-custd-fieldset="">
            <legend>Delivery channels</legend>
            {channels.map((channel) => {
              const checked = Boolean(draft.channelPrefs[channel.key]);
              const inputId = `custd-channel-${channel.key}`;
              return (
                <label key={channel.key} htmlFor={inputId} data-custd-checkbox="">
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => toggleChannel(channel.key, event.target.checked)}
                  />
                  <span>
                    <strong>{channel.label}</strong>
                    {channel.description && <small data-custd-muted="">{channel.description}</small>}
                  </span>
                </label>
              );
            })}
          </fieldset>

          <fieldset data-custd-fieldset="">
            <legend>Quiet hours</legend>
            <label htmlFor={quietToggleId} data-custd-checkbox="">
              <input
                id={quietToggleId}
                type="checkbox"
                checked={draft.quietHoursEnabled}
                onChange={(event) => setDraft((prev) => ({ ...prev, quietHoursEnabled: event.target.checked }))}
              />
              <span>Enable quiet hours</span>
            </label>
            <div data-custd-grid="two">
              <div data-custd-field="">
                <label htmlFor={quietStartId}>Quiet hours start</label>
                <input
                  id={quietStartId}
                  type="time"
                  value={draft.quietHoursStart ?? "22:00"}
                  disabled={!draft.quietHoursEnabled}
                  onChange={(event) => setDraft((prev) => ({ ...prev, quietHoursStart: event.target.value }))}
                />
              </div>
              <div data-custd-field="">
                <label htmlFor={quietEndId}>Quiet hours end</label>
                <input
                  id={quietEndId}
                  type="time"
                  value={draft.quietHoursEnd ?? "07:00"}
                  disabled={!draft.quietHoursEnabled}
                  onChange={(event) => setDraft((prev) => ({ ...prev, quietHoursEnd: event.target.value }))}
                />
              </div>
            </div>
          </fieldset>

          <div data-custd-grid="two">
            <div data-custd-field="">
              <label htmlFor={timezoneId}>Timezone</label>
              <input
                id={timezoneId}
                type="text"
                required
                value={draft.timezone}
                onChange={(event) => setDraft((prev) => ({ ...prev, timezone: event.target.value }))}
                placeholder="Africa/Johannesburg"
              />
            </div>
            <div data-custd-field="">
              <label htmlFor={localeId}>Locale</label>
              <input
                id={localeId}
                type="text"
                required
                value={draft.locale}
                onChange={(event) => setDraft((prev) => ({ ...prev, locale: event.target.value }))}
                placeholder="en-ZA"
              />
            </div>
          </div>

          <div>
            <button type="submit" data-custd-button="primary" disabled={saving}>
              {saving ? "Saving…" : "Save preferences"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
