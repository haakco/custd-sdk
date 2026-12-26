import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { fetchAppJson, formatComponentError } from "./app-endpoint.js";
export const CUSTD_DEFAULT_API_KEY_SCOPES = ["read", "write"];
export function createApiKeyHandlers(baseEndpoint = "/api/api-keys", options) {
    const base = baseEndpoint.replace(/\/$/, "");
    return {
        loadKeys: async () => {
            const data = await fetchAppJson(base, { method: "GET" }, options);
            return Array.isArray(data) ? data : data.keys;
        },
        createKey: (input) => fetchAppJson(base, { method: "POST", body: JSON.stringify(input) }, options),
        revokeKey: (keyId) => fetchAppJson(`${base}/${encodeURIComponent(keyId)}`, { method: "DELETE" }, options),
    };
}
export function CustdApiKeyManager({ keys: providedKeys, loadKeys, endpoint = "/api/api-keys", endpointOptions, availableScopes = CUSTD_DEFAULT_API_KEY_SCOPES, onCreateKey, onRevokeKey, title = "API keys", className, }) {
    const defaultHandlers = useMemo(() => createApiKeyHandlers(endpoint, endpointOptions), [endpoint, endpointOptions]);
    const [keys, setKeys] = useState(providedKeys ?? []);
    const [loading, setLoading] = useState(providedKeys === undefined);
    const [busyKey, setBusyKey] = useState(null);
    const [error, setError] = useState(null);
    const [status, setStatus] = useState(null);
    const [name, setName] = useState("");
    const [selectedScopes, setSelectedScopes] = useState(availableScopes[0] ? [availableScopes[0]] : []);
    const [createdSecret, setCreatedSecret] = useState(null);
    const [copied, setCopied] = useState(false);
    const [pendingRevokeId, setPendingRevokeId] = useState(null);
    const nameId = useId();
    useEffect(() => {
        if (providedKeys !== undefined) {
            setKeys(providedKeys);
            setLoading(false);
        }
    }, [providedKeys]);
    useEffect(() => {
        if (providedKeys !== undefined)
            return;
        let active = true;
        setLoading(true);
        setError(null);
        void (loadKeys ?? defaultHandlers.loadKeys)()
            .then((loaded) => {
            if (active)
                setKeys(loaded);
        })
            .catch((err) => {
            if (active)
                setError(formatComponentError(err, "Unable to load API keys."));
        })
            .finally(() => {
            if (active)
                setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [providedKeys, loadKeys, defaultHandlers]);
    function toggleScope(scope, checked) {
        setSelectedScopes((prev) => (checked ? [...new Set([...prev, scope])] : prev.filter((item) => item !== scope)));
    }
    async function handleCreate(event) {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed)
            return;
        if (selectedScopes.length === 0) {
            setError("Select at least one scope for the API key.");
            return;
        }
        setBusyKey("create");
        setError(null);
        setStatus(null);
        setCopied(false);
        try {
            const result = await (onCreateKey ?? defaultHandlers.createKey)({
                name: trimmed,
                scopes: selectedScopes,
            });
            setKeys((prev) => [result.key, ...prev]);
            setCreatedSecret(result);
            setName("");
            setStatus(`Created API key "${result.key.name}". Copy the secret now; it will not be shown again.`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to create API key."));
        }
        finally {
            setBusyKey(null);
        }
    }
    async function handleCopySecret() {
        if (!createdSecret)
            return;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(createdSecret.rawKey);
            }
            setCopied(true);
            setStatus("API key copied to clipboard.");
        }
        catch {
            setError("Could not copy automatically. Select and copy the key manually.");
        }
    }
    async function handleConfirmRevoke(record) {
        setBusyKey(`revoke:${record.id}`);
        setError(null);
        setStatus(null);
        try {
            await (onRevokeKey ?? defaultHandlers.revokeKey)(record.id);
            const revokedAt = new Date().toISOString();
            setKeys((prev) => prev.map((item) => (item.id === record.id ? { ...item, revokedAt } : item)));
            setPendingRevokeId(null);
            setStatus(`Revoked API key "${record.name}".`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to revoke API key."));
        }
        finally {
            setBusyKey(null);
        }
    }
    return (_jsxs("section", { className: className, "data-custd-panel": "", "data-custd-api-keys": "", "aria-busy": loading || undefined, children: [_jsx("header", { "data-custd-header": "", children: _jsx("h2", { children: title }) }), error && (_jsx("p", { role: "alert", "data-custd-alert": "error", children: error })), status && (_jsx("p", { role: "status", "data-custd-alert": "status", children: status })), createdSecret && (_jsxs("section", { "aria-label": "New API key secret", "data-custd-secret-receipt": "", children: [_jsxs("p", { children: [_jsxs("strong", { children: ["One-time API key secret for ", createdSecret.key.name] }), " \u2014 store this key securely now. You will not be able to view it again."] }), _jsxs("div", { "data-custd-secret-row": "", children: [_jsx("code", { "data-custd-code": "", children: createdSecret.rawKey }), _jsx("button", { type: "button", "data-custd-button": "secondary", onClick: () => void handleCopySecret(), children: copied ? "Copied" : "Copy key" }), _jsx("button", { type: "button", "data-custd-button": "ghost", onClick: () => setCreatedSecret(null), children: "Dismiss" })] })] })), _jsxs("form", { "data-custd-form": "stacked", onSubmit: (event) => void handleCreate(event), "aria-label": "Create API key", children: [_jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: nameId, children: "Key name" }), _jsx("input", { id: nameId, type: "text", required: true, value: name, onChange: (event) => setName(event.target.value), placeholder: "e.g. CI deployment sync" })] }), _jsxs("fieldset", { "data-custd-fieldset": "", children: [_jsx("legend", { children: "Scopes" }), _jsx("div", { "data-custd-chip-group": "", children: availableScopes.map((scope) => {
                                    const scopeId = `custd-scope-${scope}`;
                                    return (_jsxs("label", { htmlFor: scopeId, "data-custd-checkbox": "inline", children: [_jsx("input", { id: scopeId, type: "checkbox", checked: selectedScopes.includes(scope), onChange: (event) => toggleScope(scope, event.target.checked) }), _jsx("span", { children: scope })] }, scope));
                                }) })] }), _jsx("div", { children: _jsx("button", { type: "submit", "data-custd-button": "primary", disabled: busyKey === "create", children: busyKey === "create" ? "Creating…" : "Create API key" }) })] }), loading ? (_jsx("p", { role: "status", "data-custd-loading": "", children: "Loading API keys\u2026" })) : keys.length === 0 ? (_jsx("p", { "data-custd-empty": "", children: "No API keys created yet." })) : (_jsx("div", { "data-custd-table-wrap": "", children: _jsxs("table", { "data-custd-table": "", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Name" }), _jsx("th", { scope: "col", children: "Prefix" }), _jsx("th", { scope: "col", children: "Scopes" }), _jsx("th", { scope: "col", children: "Last used" }), _jsx("th", { scope: "col", children: "Status" }), _jsx("th", { scope: "col", children: "Actions" })] }) }), _jsx("tbody", { children: keys.map((record) => {
                                const revoked = Boolean(record.revokedAt);
                                const confirming = pendingRevokeId === record.id;
                                return (_jsxs("tr", { children: [_jsx("td", { children: record.name }), _jsx("td", { children: _jsx("code", { "data-custd-code": "", children: record.keyPrefix }) }), _jsx("td", { children: record.scopes.join(", ") || "—" }), _jsx("td", { children: record.lastUsedAt ?? "Never used" }), _jsx("td", { children: _jsx("span", { "data-custd-badge": revoked ? "muted" : "success", children: revoked ? "Revoked" : "Active" }) }), _jsx("td", { children: revoked ? (_jsx("span", { "data-custd-muted": "", children: "Revoked" })) : confirming ? (_jsxs("div", { "data-custd-item-actions": "", children: [_jsx("button", { type: "button", "data-custd-button": "danger", "aria-label": `Confirm revoke ${record.name}`, disabled: busyKey !== null, onClick: () => void handleConfirmRevoke(record), children: "Confirm revoke" }), _jsx("button", { type: "button", "data-custd-button": "ghost", disabled: busyKey !== null, onClick: () => setPendingRevokeId(null), children: "Cancel" })] })) : (_jsx("button", { type: "button", "data-custd-button": "danger", "aria-label": `Revoke ${record.name}`, disabled: busyKey !== null, onClick: () => setPendingRevokeId(record.id), children: "Revoke" })) })] }, record.id));
                            }) })] }) }))] }));
}
export const CUSTD_DEFAULT_WEBHOOK_EVENTS = ["record.created", "record.updated", "record.deleted"];
export function createWebhookHandlers(baseEndpoint = "/api/webhooks", options) {
    const base = baseEndpoint.replace(/\/$/, "");
    return {
        loadWebhooks: async () => {
            const data = await fetchAppJson(base, { method: "GET" }, options);
            return Array.isArray(data) ? data : data.webhooks;
        },
        createWebhook: (input) => fetchAppJson(base, { method: "POST", body: JSON.stringify(input) }, options),
        updateWebhook: (webhookId, input) => fetchAppJson(`${base}/${encodeURIComponent(webhookId)}`, { method: "PATCH", body: JSON.stringify(input) }, options),
        deleteWebhook: (webhookId) => fetchAppJson(`${base}/${encodeURIComponent(webhookId)}`, { method: "DELETE" }, options),
        loadDeliveries: async (webhookId) => {
            const data = await fetchAppJson(`${base}/${encodeURIComponent(webhookId)}/deliveries`, { method: "GET" }, options);
            return Array.isArray(data) ? data : data.deliveries;
        },
        replayDelivery: (webhookId, deliveryId) => fetchAppJson(`${base}/${encodeURIComponent(webhookId)}/deliveries/${encodeURIComponent(deliveryId)}/replay`, { method: "POST" }, options),
    };
}
export function CustdWebhookManager({ webhooks: providedWebhooks, deliveriesByWebhookId: providedDeliveries, loadWebhooks, loadDeliveries, endpoint = "/api/webhooks", endpointOptions, availableEvents = CUSTD_DEFAULT_WEBHOOK_EVENTS, onCreateWebhook, onUpdateWebhook, onDeleteWebhook, onReplayDelivery, title = "Webhooks", className, }) {
    const defaultHandlers = useMemo(() => createWebhookHandlers(endpoint, endpointOptions), [endpoint, endpointOptions]);
    const [webhooks, setWebhooks] = useState(providedWebhooks ?? []);
    const [deliveriesMap, setDeliveriesMap] = useState(providedDeliveries ?? {});
    const [selectedWebhookId, setSelectedWebhookId] = useState(null);
    const [loading, setLoading] = useState(providedWebhooks === undefined);
    const [loadingDeliveries, setLoadingDeliveries] = useState(false);
    const [busyKey, setBusyKey] = useState(null);
    const [error, setError] = useState(null);
    const [status, setStatus] = useState(null);
    const [url, setUrl] = useState("");
    const [selectedEvents, setSelectedEvents] = useState(availableEvents[0] ? [availableEvents[0]] : []);
    const urlId = useId();
    useEffect(() => {
        if (providedWebhooks !== undefined) {
            setWebhooks(providedWebhooks);
            setLoading(false);
        }
    }, [providedWebhooks]);
    useEffect(() => {
        if (providedDeliveries !== undefined) {
            setDeliveriesMap(providedDeliveries);
        }
    }, [providedDeliveries]);
    useEffect(() => {
        if (providedWebhooks !== undefined)
            return;
        let active = true;
        setLoading(true);
        setError(null);
        void (loadWebhooks ?? defaultHandlers.loadWebhooks)()
            .then((loaded) => {
            if (active)
                setWebhooks(loaded);
        })
            .catch((err) => {
            if (active)
                setError(formatComponentError(err, "Unable to load webhooks."));
        })
            .finally(() => {
            if (active)
                setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [providedWebhooks, loadWebhooks, defaultHandlers]);
    function toggleEvent(eventName, checked) {
        setSelectedEvents((prev) => checked ? [...new Set([...prev, eventName])] : prev.filter((item) => item !== eventName));
    }
    async function handleCreate(event) {
        event.preventDefault();
        const trimmed = url.trim();
        if (!trimmed)
            return;
        if (selectedEvents.length === 0) {
            setError("Select at least one webhook event.");
            return;
        }
        setBusyKey("create");
        setError(null);
        setStatus(null);
        try {
            const created = await (onCreateWebhook ?? defaultHandlers.createWebhook)({
                url: trimmed,
                events: selectedEvents,
                enabled: true,
            });
            setWebhooks((prev) => [created, ...prev]);
            setUrl("");
            setStatus(`Added webhook endpoint ${created.url}.`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to add webhook endpoint."));
        }
        finally {
            setBusyKey(null);
        }
    }
    async function handleToggle(webhook) {
        const nextEnabled = !webhook.enabled;
        setBusyKey(`toggle:${webhook.id}`);
        setError(null);
        setStatus(null);
        try {
            const updated = await (onUpdateWebhook ?? defaultHandlers.updateWebhook)(webhook.id, { enabled: nextEnabled });
            setWebhooks((prev) => prev.map((item) => (item.id === webhook.id ? (updated ?? { ...item, enabled: nextEnabled }) : item)));
            setStatus(`${nextEnabled ? "Enabled" : "Paused"} webhook ${webhook.url}.`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to update webhook."));
        }
        finally {
            setBusyKey(null);
        }
    }
    async function handleDelete(webhook) {
        setBusyKey(`delete:${webhook.id}`);
        setError(null);
        setStatus(null);
        try {
            await (onDeleteWebhook ?? defaultHandlers.deleteWebhook)(webhook.id);
            setWebhooks((prev) => prev.filter((item) => item.id !== webhook.id));
            if (selectedWebhookId === webhook.id) {
                setSelectedWebhookId(null);
            }
            setStatus(`Deleted webhook ${webhook.url}.`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to delete webhook."));
        }
        finally {
            setBusyKey(null);
        }
    }
    async function handleSelectDeliveries(webhookId) {
        if (selectedWebhookId === webhookId) {
            setSelectedWebhookId(null);
            return;
        }
        setSelectedWebhookId(webhookId);
        if (providedDeliveries?.[webhookId] && !loadDeliveries)
            return;
        setLoadingDeliveries(true);
        setError(null);
        try {
            const deliveries = await (loadDeliveries ?? defaultHandlers.loadDeliveries)(webhookId);
            setDeliveriesMap((prev) => ({ ...prev, [webhookId]: deliveries }));
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to load webhook deliveries."));
        }
        finally {
            setLoadingDeliveries(false);
        }
    }
    async function handleReplay(webhookId, delivery) {
        setBusyKey(`replay:${delivery.id}`);
        setError(null);
        setStatus(null);
        try {
            const updated = await (onReplayDelivery ?? defaultHandlers.replayDelivery)(webhookId, delivery.id);
            if (updated) {
                setDeliveriesMap((prev) => ({
                    ...prev,
                    [webhookId]: (prev[webhookId] ?? []).map((item) => (item.id === delivery.id ? updated : item)),
                }));
            }
            setStatus(`Queued replay for ${delivery.eventType} delivery.`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to replay webhook delivery."));
        }
        finally {
            setBusyKey(null);
        }
    }
    const activeDeliveries = selectedWebhookId ? (deliveriesMap[selectedWebhookId] ?? []) : [];
    return (_jsxs("section", { className: className, "data-custd-panel": "", "data-custd-webhooks": "", "aria-busy": loading || undefined, children: [_jsx("header", { "data-custd-header": "", children: _jsx("h2", { children: title }) }), error && (_jsx("p", { role: "alert", "data-custd-alert": "error", children: error })), status && (_jsx("p", { role: "status", "data-custd-alert": "status", children: status })), _jsxs("form", { "data-custd-form": "stacked", onSubmit: (event) => void handleCreate(event), "aria-label": "Add webhook endpoint", children: [_jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: urlId, children: "Endpoint URL" }), _jsx("input", { id: urlId, type: "url", required: true, value: url, onChange: (event) => setUrl(event.target.value), placeholder: "https://hooks.organisation.example/custd" })] }), _jsxs("fieldset", { "data-custd-fieldset": "", children: [_jsx("legend", { children: "Events" }), _jsx("div", { "data-custd-chip-group": "", children: availableEvents.map((eventName) => {
                                    const eventId = `custd-webhook-event-${eventName}`;
                                    return (_jsxs("label", { htmlFor: eventId, "data-custd-checkbox": "inline", children: [_jsx("input", { id: eventId, type: "checkbox", checked: selectedEvents.includes(eventName), onChange: (event) => toggleEvent(eventName, event.target.checked) }), _jsx("span", { children: eventName })] }, eventName));
                                }) })] }), _jsx("div", { children: _jsx("button", { type: "submit", "data-custd-button": "primary", disabled: busyKey === "create", children: busyKey === "create" ? "Adding…" : "Add webhook" }) })] }), loading ? (_jsx("p", { role: "status", "data-custd-loading": "", children: "Loading webhooks\u2026" })) : webhooks.length === 0 ? (_jsx("p", { "data-custd-empty": "", children: "No webhook endpoints configured yet." })) : (_jsx("ul", { "data-custd-list": "", children: webhooks.map((webhook) => {
                    const expanded = selectedWebhookId === webhook.id;
                    return (_jsxs("li", { "data-custd-list-item": "", children: [_jsxs("div", { "data-custd-item-main": "", children: [_jsx("strong", { children: webhook.url }), _jsxs("span", { "data-custd-muted": "", children: ["Events: ", webhook.events.join(", ") || "None"] }), _jsx("span", { "data-custd-badge": webhook.enabled ? "success" : "muted", children: webhook.enabled ? "Enabled" : "Paused" })] }), _jsxs("div", { "data-custd-item-actions": "", children: [_jsx("button", { type: "button", "data-custd-button": "secondary", "aria-pressed": webhook.enabled, disabled: busyKey !== null, onClick: () => void handleToggle(webhook), children: webhook.enabled ? "Pause" : "Enable" }), _jsx("button", { type: "button", "data-custd-button": "secondary", "aria-expanded": expanded, onClick: () => void handleSelectDeliveries(webhook.id), children: expanded ? "Hide deliveries" : "Deliveries" }), _jsx("button", { type: "button", "data-custd-button": "danger", "aria-label": `Delete webhook ${webhook.url}`, disabled: busyKey !== null, onClick: () => void handleDelete(webhook), children: "Delete" })] })] }, webhook.id));
                }) })), selectedWebhookId && (_jsxs("div", { "data-custd-subsection": "", "aria-busy": loadingDeliveries || undefined, children: [_jsx("h3", { children: "Delivery history" }), loadingDeliveries ? (_jsx("p", { role: "status", "data-custd-loading": "", children: "Loading deliveries\u2026" })) : activeDeliveries.length === 0 ? (_jsx("p", { "data-custd-empty": "", children: "No deliveries recorded for this webhook yet." })) : (_jsx("div", { "data-custd-table-wrap": "", children: _jsxs("table", { "data-custd-table": "", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Event" }), _jsx("th", { scope: "col", children: "Status" }), _jsx("th", { scope: "col", children: "Attempts" }), _jsx("th", { scope: "col", children: "HTTP" }), _jsx("th", { scope: "col", children: "Last error" }), _jsx("th", { scope: "col", children: "Action" })] }) }), _jsx("tbody", { children: activeDeliveries.map((delivery) => (_jsxs("tr", { children: [_jsx("td", { children: delivery.eventType }), _jsx("td", { children: _jsx("span", { "data-custd-badge": delivery.status === "delivered" ? "success" : "warning", children: delivery.status }) }), _jsx("td", { children: delivery.attempts }), _jsx("td", { children: delivery.lastStatusCode ?? "—" }), _jsx("td", { children: delivery.lastError ?? "—" }), _jsx("td", { children: _jsx("button", { type: "button", "data-custd-button": "secondary", "aria-label": `Replay delivery ${delivery.id}`, disabled: busyKey !== null, onClick: () => void handleReplay(selectedWebhookId, delivery), children: "Replay" }) })] }, delivery.id))) })] }) }))] }))] }));
}
export function createAuditLogFetcher(endpoint = "/api/audit-events", options) {
    return async (filter) => {
        const params = new URLSearchParams();
        if (filter.action)
            params.set("action", filter.action);
        if (filter.actorSubject)
            params.set("actorSubject", filter.actorSubject);
        if (filter.resourceType)
            params.set("resourceType", filter.resourceType);
        if (filter.outcome)
            params.set("outcome", filter.outcome);
        if (filter.search)
            params.set("search", filter.search);
        const query = params.toString();
        const url = query ? `${endpoint}?${query}` : endpoint;
        const data = await fetchAppJson(url, { method: "GET" }, options);
        return Array.isArray(data) ? data : data.events;
    };
}
export function CustdAuditLogViewer({ events: providedEvents, loadEvents, endpoint = "/api/audit-events", endpointOptions, title = "Audit log", className, }) {
    const defaultFetcher = useMemo(() => createAuditLogFetcher(endpoint, endpointOptions), [endpoint, endpointOptions]);
    const [events, setEvents] = useState(providedEvents ?? []);
    const [loading, setLoading] = useState(providedEvents === undefined);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState("");
    const [actionFilter, setActionFilter] = useState("");
    const [outcomeFilter, setOutcomeFilter] = useState("");
    const searchId = useId();
    const actionId = useId();
    const outcomeId = useId();
    useEffect(() => {
        if (providedEvents !== undefined) {
            setEvents(providedEvents);
            setLoading(false);
        }
    }, [providedEvents]);
    const fetchEvents = useCallback(async (filter) => {
        if (providedEvents !== undefined && !loadEvents)
            return;
        setLoading(true);
        setError(null);
        try {
            const result = await (loadEvents ?? defaultFetcher)(filter);
            setEvents(result);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to load audit log."));
        }
        finally {
            setLoading(false);
        }
    }, [providedEvents, loadEvents, defaultFetcher]);
    useEffect(() => {
        if (providedEvents !== undefined && !loadEvents)
            return;
        void fetchEvents({
            action: actionFilter || undefined,
            outcome: outcomeFilter || undefined,
            search: search.trim() || undefined,
        });
    }, [providedEvents, loadEvents, fetchEvents, actionFilter, outcomeFilter, search]);
    const visibleEvents = useMemo(() => {
        const query = search.trim().toLowerCase();
        return events.filter((event) => {
            if (actionFilter && !event.action.toLowerCase().includes(actionFilter.toLowerCase())) {
                return false;
            }
            if (outcomeFilter && event.outcome !== outcomeFilter) {
                return false;
            }
            if (!query)
                return true;
            return [
                event.action,
                event.actorSubject,
                event.resourceType,
                event.resourceId ?? "",
                event.outcome,
                ...(event.changedFields ?? []),
            ].some((value) => value.toLowerCase().includes(query));
        });
    }, [events, actionFilter, outcomeFilter, search]);
    const outcomes = useMemo(() => {
        const values = new Set(["success", "failure", "denied"]);
        for (const event of events) {
            if (event.outcome)
                values.add(event.outcome);
        }
        return [...values];
    }, [events]);
    return (_jsxs("section", { className: className, "data-custd-panel": "", "data-custd-audit-log": "", "aria-busy": loading || undefined, children: [_jsx("header", { "data-custd-header": "", children: _jsx("h2", { children: title }) }), _jsxs("search", { "data-custd-form": "inline", "aria-label": "Filter audit events", children: [_jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: searchId, children: "Search" }), _jsx("input", { id: searchId, type: "search", value: search, onChange: (event) => setSearch(event.target.value), placeholder: "Actor, resource, or field" })] }), _jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: actionId, children: "Action" }), _jsx("input", { id: actionId, type: "text", value: actionFilter, onChange: (event) => setActionFilter(event.target.value), placeholder: "e.g. member.invited" })] }), _jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: outcomeId, children: "Outcome" }), _jsxs("select", { id: outcomeId, value: outcomeFilter, onChange: (event) => setOutcomeFilter(event.target.value), children: [_jsx("option", { value: "", children: "All outcomes" }), outcomes.map((outcome) => (_jsx("option", { value: outcome, children: outcome }, outcome)))] })] })] }), error && (_jsx("p", { role: "alert", "data-custd-alert": "error", children: error })), loading ? (_jsx("p", { role: "status", "data-custd-loading": "", children: "Loading audit events\u2026" })) : visibleEvents.length === 0 ? (_jsx("p", { "data-custd-empty": "", children: "No audit events match the current filter." })) : (_jsx("div", { "data-custd-table-wrap": "", children: _jsxs("table", { "data-custd-table": "", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Timestamp" }), _jsx("th", { scope: "col", children: "Action" }), _jsx("th", { scope: "col", children: "Actor" }), _jsx("th", { scope: "col", children: "Resource" }), _jsx("th", { scope: "col", children: "Outcome" }), _jsx("th", { scope: "col", children: "Changed fields" })] }) }), _jsx("tbody", { children: visibleEvents.map((event) => (_jsxs("tr", { children: [_jsx("td", { children: event.occurredAt }), _jsx("td", { children: _jsx("code", { "data-custd-code": "", children: event.action }) }), _jsx("td", { children: event.actorSubject }), _jsx("td", { children: event.resourceId ? `${event.resourceType}/${event.resourceId}` : event.resourceType }), _jsx("td", { children: _jsx("span", { "data-custd-badge": event.outcome === "success" ? "success" : "warning", children: event.outcome }) }), _jsx("td", { children: event.changedFields?.length ? event.changedFields.join(", ") : "—" })] }, event.eventId))) })] }) }))] }));
}
