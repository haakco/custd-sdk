import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { fetchAppJson, formatComponentError, isSafeActionUrl, usePopoverDismissal, } from "./app-endpoint.js";
export const CUSTD_DEFAULT_NOTIFICATION_CHANNELS = [
    { key: "in_app", label: "In-app notifications", description: "Show alerts in the notification inbox." },
    { key: "email", label: "Email notifications", description: "Send updates to your email address." },
    { key: "sms", label: "SMS notifications", description: "Send urgent updates by text message." },
];
export function createNotificationInboxHandlers(baseEndpoint = "/api/custd/notifications/inbox", options) {
    const base = baseEndpoint.replace(/\/$/, "");
    return {
        loadInbox: () => fetchAppJson(base, { method: "GET" }, options),
        markRead: (notificationId) => fetchAppJson(`${base}/${encodeURIComponent(notificationId)}/read`, { method: "POST" }, options),
        markAllRead: () => fetchAppJson(`${base}/read-all`, { method: "POST" }, options),
    };
}
function computeUnreadCount(items) {
    return items.filter((item) => !item.readAt).length;
}
export function CustdNotificationInbox({ items: providedItems, unreadCount: providedUnreadCount, loadInbox, endpoint = "/api/custd/notifications/inbox", endpointOptions, onMarkRead, onMarkAllRead, label = "Notifications", emptyLabel = "You are all caught up.", className, }) {
    const defaultHandlers = useMemo(() => createNotificationInboxHandlers(endpoint, endpointOptions), [endpoint, endpointOptions]);
    const [items, setItems] = useState(providedItems ?? []);
    const [unreadCount, setUnreadCount] = useState(providedUnreadCount ?? (providedItems ? computeUnreadCount(providedItems) : 0));
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(providedItems === undefined);
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState(null);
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
        if (providedItems !== undefined && !loadInbox)
            return;
        setLoading(true);
        setError(null);
        try {
            const page = await (loadInbox ?? defaultHandlers.loadInbox)();
            setItems(page.items);
            setUnreadCount(page.unreadCount);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to load notifications."));
        }
        finally {
            setLoading(false);
        }
    }, [providedItems, loadInbox, defaultHandlers]);
    useEffect(() => {
        if (providedItems !== undefined)
            return;
        void refresh();
    }, [providedItems, refresh]);
    async function handleMarkRead(notification) {
        if (notification.readAt)
            return;
        setBusyId(notification.id);
        setError(null);
        try {
            await (onMarkRead ?? defaultHandlers.markRead)(notification.id);
            const now = new Date().toISOString();
            setItems((prev) => prev.map((item) => (item.id === notification.id ? { ...item, readAt: now } : item)));
            setUnreadCount((count) => Math.max(0, count - 1));
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to mark notification as read."));
        }
        finally {
            setBusyId(null);
        }
    }
    async function handleMarkAllRead() {
        if (unreadCount === 0)
            return;
        setBusyId("__all__");
        setError(null);
        try {
            await (onMarkAllRead ?? defaultHandlers.markAllRead)();
            const now = new Date().toISOString();
            setItems((prev) => prev.map((item) => (item.readAt ? item : { ...item, readAt: now })));
            setUnreadCount(0);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to mark all notifications as read."));
        }
        finally {
            setBusyId(null);
        }
    }
    const triggerLabel = unreadCount > 0 ? `${label} (${unreadCount} unread)` : label;
    return (_jsxs("div", { ref: root, className: className, "data-custd-notification-inbox": "", children: [_jsxs("button", { ref: trigger, type: "button", "data-custd-inbox-trigger": "", "aria-label": triggerLabel, "aria-expanded": open, "aria-controls": panelId, onClick: () => setOpen((current) => !current), children: [_jsxs("svg", { "aria-hidden": "true", width: "18", height: "18", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", children: [_jsx("path", { d: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" }), _jsx("path", { d: "M13.73 21a2 2 0 0 1-3.46 0" })] }), unreadCount > 0 && (_jsx("span", { "data-custd-unread-badge": "", "aria-hidden": "true", children: unreadCount }))] }), _jsxs("section", { id: panelId, "aria-label": label, "data-custd-inbox-panel": "", "aria-busy": loading || undefined, hidden: !open, children: [_jsxs("header", { "data-custd-header": "", children: [_jsx("h2", { children: label }), _jsx("button", { type: "button", "data-custd-button": "ghost", disabled: unreadCount === 0 || busyId !== null, onClick: () => void handleMarkAllRead(), children: "Mark all read" })] }), error && (_jsxs("div", { role: "alert", "data-custd-alert": "error", children: [_jsx("span", { children: error }), providedItems === undefined && (_jsx("button", { type: "button", "data-custd-button": "ghost", onClick: () => void refresh(), children: "Retry" }))] })), loading ? (_jsx("p", { role: "status", "data-custd-loading": "", children: "Loading notifications\u2026" })) : items.length === 0 ? (_jsx("p", { "data-custd-empty": "", children: emptyLabel })) : (_jsx("ul", { "data-custd-list": "", children: items.map((item) => {
                            const unread = !item.readAt;
                            return (_jsxs("li", { "data-custd-list-item": "", "data-unread": unread ? "true" : "false", "data-urgent": item.urgent ? "true" : undefined, children: [_jsxs("div", { "data-custd-item-main": "", children: [_jsx("strong", { children: item.title }), _jsx("p", { children: item.body }), _jsx("small", { "data-custd-muted": "", children: item.createdAt }), isSafeActionUrl(item.actionUrl) && (_jsx("a", { href: item.actionUrl, "data-custd-link": "", children: "Open details" }))] }), unread && (_jsx("button", { type: "button", "data-custd-button": "ghost", "aria-label": `Mark "${item.title}" as read`, disabled: busyId !== null, onClick: () => void handleMarkRead(item), children: "Mark read" }))] }, item.id));
                        }) }))] })] }));
}
export function createNotificationPreferencesHandlers(endpoint = "/api/custd/notifications/preferences", options) {
    return {
        loadPreferences: () => fetchAppJson(endpoint, { method: "GET" }, options),
        savePreferences: (data) => fetchAppJson(endpoint, { method: "PUT", body: JSON.stringify(data) }, options),
    };
}
const DEFAULT_PREFERENCES = {
    channelPrefs: { in_app: true, email: true, sms: false },
    quietHoursEnabled: false,
    quietHoursStart: "22:00",
    quietHoursEnd: "07:00",
    timezone: "UTC",
    locale: "en-US",
};
export function CustdNotificationPreferences({ preferences: providedPrefs, loadPreferences, endpoint = "/api/custd/notifications/preferences", endpointOptions, channels = CUSTD_DEFAULT_NOTIFICATION_CHANNELS, onSave, title = "Notification preferences", className, }) {
    const defaultHandlers = useMemo(() => createNotificationPreferencesHandlers(endpoint, endpointOptions), [endpoint, endpointOptions]);
    const [draft, setDraft] = useState(providedPrefs ?? DEFAULT_PREFERENCES);
    const [loading, setLoading] = useState(providedPrefs === undefined);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [status, setStatus] = useState(null);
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
        if (providedPrefs !== undefined)
            return;
        let active = true;
        setLoading(true);
        setError(null);
        void (loadPreferences ?? defaultHandlers.loadPreferences)()
            .then((loaded) => {
            if (!active)
                return;
            setDraft(loaded);
        })
            .catch((err) => {
            if (!active)
                return;
            setError(formatComponentError(err, "Unable to load notification preferences."));
        })
            .finally(() => {
            if (active)
                setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [providedPrefs, loadPreferences, defaultHandlers]);
    function toggleChannel(channelKey, enabled) {
        setDraft((prev) => ({
            ...prev,
            channelPrefs: { ...prev.channelPrefs, [channelKey]: enabled },
        }));
    }
    async function handleSubmit(event) {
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
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to save notification preferences."));
        }
        finally {
            setSaving(false);
        }
    }
    return (_jsxs("section", { className: className, "data-custd-panel": "", "data-custd-notification-preferences": "", "aria-busy": loading || saving || undefined, children: [_jsx("header", { "data-custd-header": "", children: _jsx("h2", { children: title }) }), error && (_jsx("p", { role: "alert", "data-custd-alert": "error", children: error })), status && (_jsx("p", { role: "status", "data-custd-alert": "status", children: status })), loading ? (_jsx("p", { role: "status", "data-custd-loading": "", children: "Loading preferences\u2026" })) : (_jsxs("form", { "data-custd-form": "stacked", onSubmit: (event) => void handleSubmit(event), children: [_jsxs("fieldset", { "data-custd-fieldset": "", children: [_jsx("legend", { children: "Delivery channels" }), channels.map((channel) => {
                                const checked = Boolean(draft.channelPrefs[channel.key]);
                                const inputId = `custd-channel-${channel.key}`;
                                return (_jsxs("label", { htmlFor: inputId, "data-custd-checkbox": "", children: [_jsx("input", { id: inputId, type: "checkbox", checked: checked, onChange: (event) => toggleChannel(channel.key, event.target.checked) }), _jsxs("span", { children: [_jsx("strong", { children: channel.label }), channel.description && _jsx("small", { "data-custd-muted": "", children: channel.description })] })] }, channel.key));
                            })] }), _jsxs("fieldset", { "data-custd-fieldset": "", children: [_jsx("legend", { children: "Quiet hours" }), _jsxs("label", { htmlFor: quietToggleId, "data-custd-checkbox": "", children: [_jsx("input", { id: quietToggleId, type: "checkbox", checked: draft.quietHoursEnabled, onChange: (event) => setDraft((prev) => ({ ...prev, quietHoursEnabled: event.target.checked })) }), _jsx("span", { children: "Enable quiet hours" })] }), _jsxs("div", { "data-custd-grid": "two", children: [_jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: quietStartId, children: "Quiet hours start" }), _jsx("input", { id: quietStartId, type: "time", value: draft.quietHoursStart ?? "22:00", disabled: !draft.quietHoursEnabled, onChange: (event) => setDraft((prev) => ({ ...prev, quietHoursStart: event.target.value })) })] }), _jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: quietEndId, children: "Quiet hours end" }), _jsx("input", { id: quietEndId, type: "time", value: draft.quietHoursEnd ?? "07:00", disabled: !draft.quietHoursEnabled, onChange: (event) => setDraft((prev) => ({ ...prev, quietHoursEnd: event.target.value })) })] })] })] }), _jsxs("div", { "data-custd-grid": "two", children: [_jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: timezoneId, children: "Timezone" }), _jsx("input", { id: timezoneId, type: "text", required: true, value: draft.timezone, onChange: (event) => setDraft((prev) => ({ ...prev, timezone: event.target.value })), placeholder: "Africa/Johannesburg" })] }), _jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: localeId, children: "Locale" }), _jsx("input", { id: localeId, type: "text", required: true, value: draft.locale, onChange: (event) => setDraft((prev) => ({ ...prev, locale: event.target.value })), placeholder: "en-ZA" })] })] }), _jsx("div", { children: _jsx("button", { type: "submit", "data-custd-button": "primary", disabled: saving, children: saving ? "Saving…" : "Save preferences" }) })] }))] }));
}
