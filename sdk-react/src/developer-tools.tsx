import { type FormEvent, useCallback, useEffect, useId, useMemo, useState } from "react";
import { type AppEndpointOptions, fetchAppJson, formatComponentError } from "./app-endpoint.js";

export type CustdApiKeyRecord = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  createdBy?: string;
  createdAt: string;
  expiresAt?: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
};

export type CustdCreateApiKeyInput = {
  name: string;
  scopes: string[];
  expiresAt?: string;
};

export type CustdCreateApiKeyResult = {
  key: CustdApiKeyRecord;
  rawKey: string;
};

export type CustdApiKeyHandlers = {
  loadKeys: () => Promise<CustdApiKeyRecord[]>;
  createKey: (input: CustdCreateApiKeyInput) => Promise<CustdCreateApiKeyResult>;
  revokeKey: (keyId: string) => Promise<void>;
};

export const CUSTD_DEFAULT_API_KEY_SCOPES: readonly string[] = ["read", "write"];

export function createApiKeyHandlers(
  baseEndpoint = "/api/api-keys",
  options?: AppEndpointOptions,
): CustdApiKeyHandlers {
  const base = baseEndpoint.replace(/\/$/, "");
  return {
    loadKeys: async () => {
      const data = await fetchAppJson<CustdApiKeyRecord[] | { keys: CustdApiKeyRecord[] }>(
        base,
        { method: "GET" },
        options,
      );
      return Array.isArray(data) ? data : data.keys;
    },
    createKey: (input) =>
      fetchAppJson<CustdCreateApiKeyResult>(base, { method: "POST", body: JSON.stringify(input) }, options),
    revokeKey: (keyId) => fetchAppJson<void>(`${base}/${encodeURIComponent(keyId)}`, { method: "DELETE" }, options),
  };
}

export type CustdApiKeyManagerProps = {
  keys?: CustdApiKeyRecord[];
  loadKeys?: () => Promise<CustdApiKeyRecord[]>;
  endpoint?: string;
  endpointOptions?: AppEndpointOptions;
  availableScopes?: readonly string[];
  onCreateKey?: (input: CustdCreateApiKeyInput) => Promise<CustdCreateApiKeyResult>;
  onRevokeKey?: (keyId: string) => Promise<void>;
  title?: string;
  className?: string;
};

export function CustdApiKeyManager({
  keys: providedKeys,
  loadKeys,
  endpoint = "/api/api-keys",
  endpointOptions,
  availableScopes = CUSTD_DEFAULT_API_KEY_SCOPES,
  onCreateKey,
  onRevokeKey,
  title = "API keys",
  className,
}: CustdApiKeyManagerProps) {
  const defaultHandlers = useMemo(() => createApiKeyHandlers(endpoint, endpointOptions), [endpoint, endpointOptions]);
  const [keys, setKeys] = useState<CustdApiKeyRecord[]>(providedKeys ?? []);
  const [loading, setLoading] = useState<boolean>(providedKeys === undefined);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [name, setName] = useState<string>("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>(availableScopes[0] ? [availableScopes[0]] : []);
  const [createdSecret, setCreatedSecret] = useState<CustdCreateApiKeyResult | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [pendingRevokeId, setPendingRevokeId] = useState<string | null>(null);

  const nameId = useId();

  useEffect(() => {
    if (providedKeys !== undefined) {
      setKeys(providedKeys);
      setLoading(false);
    }
  }, [providedKeys]);

  useEffect(() => {
    if (providedKeys !== undefined) return;
    let active = true;
    setLoading(true);
    setError(null);
    void (loadKeys ?? defaultHandlers.loadKeys)()
      .then((loaded) => {
        if (active) setKeys(loaded);
      })
      .catch((err) => {
        if (active) setError(formatComponentError(err, "Unable to load API keys."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [providedKeys, loadKeys, defaultHandlers]);

  function toggleScope(scope: string, checked: boolean) {
    setSelectedScopes((prev) => (checked ? [...new Set([...prev, scope])] : prev.filter((item) => item !== scope)));
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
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
    } catch (err) {
      setError(formatComponentError(err, "Unable to create API key."));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCopySecret() {
    if (!createdSecret) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(createdSecret.rawKey);
      }
      setCopied(true);
      setStatus("API key copied to clipboard.");
    } catch {
      setError("Could not copy automatically. Select and copy the key manually.");
    }
  }

  async function handleConfirmRevoke(record: CustdApiKeyRecord) {
    setBusyKey(`revoke:${record.id}`);
    setError(null);
    setStatus(null);
    try {
      await (onRevokeKey ?? defaultHandlers.revokeKey)(record.id);
      const revokedAt = new Date().toISOString();
      setKeys((prev) => prev.map((item) => (item.id === record.id ? { ...item, revokedAt } : item)));
      setPendingRevokeId(null);
      setStatus(`Revoked API key "${record.name}".`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to revoke API key."));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className={className} data-custd-panel="" data-custd-api-keys="" aria-busy={loading || undefined}>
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

      {createdSecret && (
        <section aria-label="New API key secret" data-custd-secret-receipt="">
          <p>
            <strong>One-time API key secret for {createdSecret.key.name}</strong> — store this key securely now. You
            will not be able to view it again.
          </p>
          <div data-custd-secret-row="">
            <code data-custd-code="">{createdSecret.rawKey}</code>
            <button type="button" data-custd-button="secondary" onClick={() => void handleCopySecret()}>
              {copied ? "Copied" : "Copy key"}
            </button>
            <button type="button" data-custd-button="ghost" onClick={() => setCreatedSecret(null)}>
              Dismiss
            </button>
          </div>
        </section>
      )}

      <form data-custd-form="stacked" onSubmit={(event) => void handleCreate(event)} aria-label="Create API key">
        <div data-custd-field="">
          <label htmlFor={nameId}>Key name</label>
          <input
            id={nameId}
            type="text"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. CI deployment sync"
          />
        </div>

        <fieldset data-custd-fieldset="">
          <legend>Scopes</legend>
          <div data-custd-chip-group="">
            {availableScopes.map((scope) => {
              const scopeId = `custd-scope-${scope}`;
              return (
                <label key={scope} htmlFor={scopeId} data-custd-checkbox="inline">
                  <input
                    id={scopeId}
                    type="checkbox"
                    checked={selectedScopes.includes(scope)}
                    onChange={(event) => toggleScope(scope, event.target.checked)}
                  />
                  <span>{scope}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <button type="submit" data-custd-button="primary" disabled={busyKey === "create"}>
            {busyKey === "create" ? "Creating…" : "Create API key"}
          </button>
        </div>
      </form>

      {loading ? (
        <p role="status" data-custd-loading="">
          Loading API keys…
        </p>
      ) : keys.length === 0 ? (
        <p data-custd-empty="">No API keys created yet.</p>
      ) : (
        <div data-custd-table-wrap="">
          <table data-custd-table="">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Prefix</th>
                <th scope="col">Scopes</th>
                <th scope="col">Last used</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((record) => {
                const revoked = Boolean(record.revokedAt);
                const confirming = pendingRevokeId === record.id;
                return (
                  <tr key={record.id}>
                    <td>{record.name}</td>
                    <td>
                      <code data-custd-code="">{record.keyPrefix}</code>
                    </td>
                    <td>{record.scopes.join(", ") || "—"}</td>
                    <td>{record.lastUsedAt ?? "Never used"}</td>
                    <td>
                      <span data-custd-badge={revoked ? "muted" : "success"}>{revoked ? "Revoked" : "Active"}</span>
                    </td>
                    <td>
                      {revoked ? (
                        <span data-custd-muted="">Revoked</span>
                      ) : confirming ? (
                        <div data-custd-item-actions="">
                          <button
                            type="button"
                            data-custd-button="danger"
                            aria-label={`Confirm revoke ${record.name}`}
                            disabled={busyKey !== null}
                            onClick={() => void handleConfirmRevoke(record)}
                          >
                            Confirm revoke
                          </button>
                          <button
                            type="button"
                            data-custd-button="ghost"
                            disabled={busyKey !== null}
                            onClick={() => setPendingRevokeId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-custd-button="danger"
                          aria-label={`Revoke ${record.name}`}
                          disabled={busyKey !== null}
                          onClick={() => setPendingRevokeId(record.id)}
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export type CustdWebhookEndpoint = {
  id: string;
  url: string;
  events: string[];
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type CustdCreateWebhookInput = {
  url: string;
  events: string[];
  enabled?: boolean;
};

export type CustdUpdateWebhookInput = {
  url?: string;
  events?: string[];
  enabled?: boolean;
};

export type CustdWebhookDelivery = {
  id: string;
  webhookId: string;
  eventId?: string;
  eventType: string;
  status: string;
  attempts: number;
  lastStatusCode?: number | null;
  lastError?: string | null;
  deliveredAt?: string | null;
  nextAttemptAt?: string | null;
  createdAt: string;
};

export type CustdWebhookHandlers = {
  loadWebhooks: () => Promise<CustdWebhookEndpoint[]>;
  createWebhook: (input: CustdCreateWebhookInput) => Promise<CustdWebhookEndpoint>;
  updateWebhook: (webhookId: string, input: CustdUpdateWebhookInput) => Promise<CustdWebhookEndpoint>;
  deleteWebhook: (webhookId: string) => Promise<void>;
  loadDeliveries: (webhookId: string) => Promise<CustdWebhookDelivery[]>;
  replayDelivery: (webhookId: string, deliveryId: string) => Promise<CustdWebhookDelivery | undefined> | Promise<void>;
};

export const CUSTD_DEFAULT_WEBHOOK_EVENTS: readonly string[] = ["record.created", "record.updated", "record.deleted"];

export function createWebhookHandlers(
  baseEndpoint = "/api/webhooks",
  options?: AppEndpointOptions,
): CustdWebhookHandlers {
  const base = baseEndpoint.replace(/\/$/, "");
  return {
    loadWebhooks: async () => {
      const data = await fetchAppJson<CustdWebhookEndpoint[] | { webhooks: CustdWebhookEndpoint[] }>(
        base,
        { method: "GET" },
        options,
      );
      return Array.isArray(data) ? data : data.webhooks;
    },
    createWebhook: (input) =>
      fetchAppJson<CustdWebhookEndpoint>(base, { method: "POST", body: JSON.stringify(input) }, options),
    updateWebhook: (webhookId, input) =>
      fetchAppJson<CustdWebhookEndpoint>(
        `${base}/${encodeURIComponent(webhookId)}`,
        { method: "PATCH", body: JSON.stringify(input) },
        options,
      ),
    deleteWebhook: (webhookId) =>
      fetchAppJson<void>(`${base}/${encodeURIComponent(webhookId)}`, { method: "DELETE" }, options),
    loadDeliveries: async (webhookId) => {
      const data = await fetchAppJson<CustdWebhookDelivery[] | { deliveries: CustdWebhookDelivery[] }>(
        `${base}/${encodeURIComponent(webhookId)}/deliveries`,
        { method: "GET" },
        options,
      );
      return Array.isArray(data) ? data : data.deliveries;
    },
    replayDelivery: (webhookId, deliveryId) =>
      fetchAppJson<CustdWebhookDelivery>(
        `${base}/${encodeURIComponent(webhookId)}/deliveries/${encodeURIComponent(deliveryId)}/replay`,
        { method: "POST" },
        options,
      ),
  };
}

export type CustdWebhookManagerProps = {
  webhooks?: CustdWebhookEndpoint[];
  deliveriesByWebhookId?: Record<string, CustdWebhookDelivery[]>;
  loadWebhooks?: () => Promise<CustdWebhookEndpoint[]>;
  loadDeliveries?: (webhookId: string) => Promise<CustdWebhookDelivery[]>;
  endpoint?: string;
  endpointOptions?: AppEndpointOptions;
  availableEvents?: readonly string[];
  onCreateWebhook?: (input: CustdCreateWebhookInput) => Promise<CustdWebhookEndpoint>;
  onUpdateWebhook?: (
    webhookId: string,
    input: CustdUpdateWebhookInput,
  ) => Promise<CustdWebhookEndpoint | undefined> | Promise<void>;
  onDeleteWebhook?: (webhookId: string) => Promise<void>;
  onReplayDelivery?: (
    webhookId: string,
    deliveryId: string,
  ) => Promise<CustdWebhookDelivery | undefined> | Promise<void>;
  title?: string;
  className?: string;
};

export function CustdWebhookManager({
  webhooks: providedWebhooks,
  deliveriesByWebhookId: providedDeliveries,
  loadWebhooks,
  loadDeliveries,
  endpoint = "/api/webhooks",
  endpointOptions,
  availableEvents = CUSTD_DEFAULT_WEBHOOK_EVENTS,
  onCreateWebhook,
  onUpdateWebhook,
  onDeleteWebhook,
  onReplayDelivery,
  title = "Webhooks",
  className,
}: CustdWebhookManagerProps) {
  const defaultHandlers = useMemo(() => createWebhookHandlers(endpoint, endpointOptions), [endpoint, endpointOptions]);
  const [webhooks, setWebhooks] = useState<CustdWebhookEndpoint[]>(providedWebhooks ?? []);
  const [deliveriesMap, setDeliveriesMap] = useState<Record<string, CustdWebhookDelivery[]>>(providedDeliveries ?? {});
  const [selectedWebhookId, setSelectedWebhookId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(providedWebhooks === undefined);
  const [loadingDeliveries, setLoadingDeliveries] = useState<boolean>(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [url, setUrl] = useState<string>("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>(availableEvents[0] ? [availableEvents[0]] : []);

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
    if (providedWebhooks !== undefined) return;
    let active = true;
    setLoading(true);
    setError(null);
    void (loadWebhooks ?? defaultHandlers.loadWebhooks)()
      .then((loaded) => {
        if (active) setWebhooks(loaded);
      })
      .catch((err) => {
        if (active) setError(formatComponentError(err, "Unable to load webhooks."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [providedWebhooks, loadWebhooks, defaultHandlers]);

  function toggleEvent(eventName: string, checked: boolean) {
    setSelectedEvents((prev) =>
      checked ? [...new Set([...prev, eventName])] : prev.filter((item) => item !== eventName),
    );
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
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
    } catch (err) {
      setError(formatComponentError(err, "Unable to add webhook endpoint."));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggle(webhook: CustdWebhookEndpoint) {
    const nextEnabled = !webhook.enabled;
    setBusyKey(`toggle:${webhook.id}`);
    setError(null);
    setStatus(null);
    try {
      const updated = await (onUpdateWebhook ?? defaultHandlers.updateWebhook)(webhook.id, { enabled: nextEnabled });
      setWebhooks((prev) =>
        prev.map((item) => (item.id === webhook.id ? (updated ?? { ...item, enabled: nextEnabled }) : item)),
      );
      setStatus(`${nextEnabled ? "Enabled" : "Paused"} webhook ${webhook.url}.`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to update webhook."));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDelete(webhook: CustdWebhookEndpoint) {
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
    } catch (err) {
      setError(formatComponentError(err, "Unable to delete webhook."));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSelectDeliveries(webhookId: string) {
    if (selectedWebhookId === webhookId) {
      setSelectedWebhookId(null);
      return;
    }
    setSelectedWebhookId(webhookId);
    if (providedDeliveries?.[webhookId] && !loadDeliveries) return;
    setLoadingDeliveries(true);
    setError(null);
    try {
      const deliveries = await (loadDeliveries ?? defaultHandlers.loadDeliveries)(webhookId);
      setDeliveriesMap((prev) => ({ ...prev, [webhookId]: deliveries }));
    } catch (err) {
      setError(formatComponentError(err, "Unable to load webhook deliveries."));
    } finally {
      setLoadingDeliveries(false);
    }
  }

  async function handleReplay(webhookId: string, delivery: CustdWebhookDelivery) {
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
    } catch (err) {
      setError(formatComponentError(err, "Unable to replay webhook delivery."));
    } finally {
      setBusyKey(null);
    }
  }

  const activeDeliveries = selectedWebhookId ? (deliveriesMap[selectedWebhookId] ?? []) : [];

  return (
    <section className={className} data-custd-panel="" data-custd-webhooks="" aria-busy={loading || undefined}>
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

      <form data-custd-form="stacked" onSubmit={(event) => void handleCreate(event)} aria-label="Add webhook endpoint">
        <div data-custd-field="">
          <label htmlFor={urlId}>Endpoint URL</label>
          <input
            id={urlId}
            type="url"
            required
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://hooks.organisation.example/custd"
          />
        </div>
        <fieldset data-custd-fieldset="">
          <legend>Events</legend>
          <div data-custd-chip-group="">
            {availableEvents.map((eventName) => {
              const eventId = `custd-webhook-event-${eventName}`;
              return (
                <label key={eventName} htmlFor={eventId} data-custd-checkbox="inline">
                  <input
                    id={eventId}
                    type="checkbox"
                    checked={selectedEvents.includes(eventName)}
                    onChange={(event) => toggleEvent(eventName, event.target.checked)}
                  />
                  <span>{eventName}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div>
          <button type="submit" data-custd-button="primary" disabled={busyKey === "create"}>
            {busyKey === "create" ? "Adding…" : "Add webhook"}
          </button>
        </div>
      </form>

      {loading ? (
        <p role="status" data-custd-loading="">
          Loading webhooks…
        </p>
      ) : webhooks.length === 0 ? (
        <p data-custd-empty="">No webhook endpoints configured yet.</p>
      ) : (
        <ul data-custd-list="">
          {webhooks.map((webhook) => {
            const expanded = selectedWebhookId === webhook.id;
            return (
              <li key={webhook.id} data-custd-list-item="">
                <div data-custd-item-main="">
                  <strong>{webhook.url}</strong>
                  <span data-custd-muted="">Events: {webhook.events.join(", ") || "None"}</span>
                  <span data-custd-badge={webhook.enabled ? "success" : "muted"}>
                    {webhook.enabled ? "Enabled" : "Paused"}
                  </span>
                </div>
                <div data-custd-item-actions="">
                  <button
                    type="button"
                    data-custd-button="secondary"
                    aria-pressed={webhook.enabled}
                    disabled={busyKey !== null}
                    onClick={() => void handleToggle(webhook)}
                  >
                    {webhook.enabled ? "Pause" : "Enable"}
                  </button>
                  <button
                    type="button"
                    data-custd-button="secondary"
                    aria-expanded={expanded}
                    onClick={() => void handleSelectDeliveries(webhook.id)}
                  >
                    {expanded ? "Hide deliveries" : "Deliveries"}
                  </button>
                  <button
                    type="button"
                    data-custd-button="danger"
                    aria-label={`Delete webhook ${webhook.url}`}
                    disabled={busyKey !== null}
                    onClick={() => void handleDelete(webhook)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selectedWebhookId && (
        <div data-custd-subsection="" aria-busy={loadingDeliveries || undefined}>
          <h3>Delivery history</h3>
          {loadingDeliveries ? (
            <p role="status" data-custd-loading="">
              Loading deliveries…
            </p>
          ) : activeDeliveries.length === 0 ? (
            <p data-custd-empty="">No deliveries recorded for this webhook yet.</p>
          ) : (
            <div data-custd-table-wrap="">
              <table data-custd-table="">
                <thead>
                  <tr>
                    <th scope="col">Event</th>
                    <th scope="col">Status</th>
                    <th scope="col">Attempts</th>
                    <th scope="col">HTTP</th>
                    <th scope="col">Last error</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {activeDeliveries.map((delivery) => (
                    <tr key={delivery.id}>
                      <td>{delivery.eventType}</td>
                      <td>
                        <span data-custd-badge={delivery.status === "delivered" ? "success" : "warning"}>
                          {delivery.status}
                        </span>
                      </td>
                      <td>{delivery.attempts}</td>
                      <td>{delivery.lastStatusCode ?? "—"}</td>
                      <td>{delivery.lastError ?? "—"}</td>
                      <td>
                        <button
                          type="button"
                          data-custd-button="secondary"
                          aria-label={`Replay delivery ${delivery.id}`}
                          disabled={busyKey !== null}
                          onClick={() => void handleReplay(selectedWebhookId, delivery)}
                        >
                          Replay
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export type CustdAuditEvent = {
  eventId: string;
  action: string;
  actorSubject: string;
  resourceType: string;
  resourceId?: string;
  outcome: string;
  changedFields?: string[];
  occurredAt: string;
  createdAt?: string;
};

export type CustdAuditFilter = {
  action?: string;
  actorSubject?: string;
  resourceType?: string;
  outcome?: string;
  search?: string;
};

export function createAuditLogFetcher(
  endpoint = "/api/audit-events",
  options?: AppEndpointOptions,
): (filter: CustdAuditFilter) => Promise<CustdAuditEvent[]> {
  return async (filter) => {
    const params = new URLSearchParams();
    if (filter.action) params.set("action", filter.action);
    if (filter.actorSubject) params.set("actorSubject", filter.actorSubject);
    if (filter.resourceType) params.set("resourceType", filter.resourceType);
    if (filter.outcome) params.set("outcome", filter.outcome);
    if (filter.search) params.set("search", filter.search);
    const query = params.toString();
    const url = query ? `${endpoint}?${query}` : endpoint;
    const data = await fetchAppJson<CustdAuditEvent[] | { events: CustdAuditEvent[] }>(url, { method: "GET" }, options);
    return Array.isArray(data) ? data : data.events;
  };
}

export type CustdAuditLogViewerProps = {
  events?: CustdAuditEvent[];
  loadEvents?: (filter: CustdAuditFilter) => Promise<CustdAuditEvent[]>;
  endpoint?: string;
  endpointOptions?: AppEndpointOptions;
  title?: string;
  className?: string;
};

export function CustdAuditLogViewer({
  events: providedEvents,
  loadEvents,
  endpoint = "/api/audit-events",
  endpointOptions,
  title = "Audit log",
  className,
}: CustdAuditLogViewerProps) {
  const defaultFetcher = useMemo(() => createAuditLogFetcher(endpoint, endpointOptions), [endpoint, endpointOptions]);
  const [events, setEvents] = useState<CustdAuditEvent[]>(providedEvents ?? []);
  const [loading, setLoading] = useState<boolean>(providedEvents === undefined);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>("");
  const [actionFilter, setActionFilter] = useState<string>("");
  const [outcomeFilter, setOutcomeFilter] = useState<string>("");

  const searchId = useId();
  const actionId = useId();
  const outcomeId = useId();

  useEffect(() => {
    if (providedEvents !== undefined) {
      setEvents(providedEvents);
      setLoading(false);
    }
  }, [providedEvents]);

  const fetchEvents = useCallback(
    async (filter: CustdAuditFilter) => {
      if (providedEvents !== undefined && !loadEvents) return;
      setLoading(true);
      setError(null);
      try {
        const result = await (loadEvents ?? defaultFetcher)(filter);
        setEvents(result);
      } catch (err) {
        setError(formatComponentError(err, "Unable to load audit log."));
      } finally {
        setLoading(false);
      }
    },
    [providedEvents, loadEvents, defaultFetcher],
  );

  useEffect(() => {
    if (providedEvents !== undefined && !loadEvents) return;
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
      if (!query) return true;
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
    const values = new Set<string>(["success", "failure", "denied"]);
    for (const event of events) {
      if (event.outcome) values.add(event.outcome);
    }
    return [...values];
  }, [events]);

  return (
    <section className={className} data-custd-panel="" data-custd-audit-log="" aria-busy={loading || undefined}>
      <header data-custd-header="">
        <h2>{title}</h2>
      </header>

      <search data-custd-form="inline" aria-label="Filter audit events">
        <div data-custd-field="">
          <label htmlFor={searchId}>Search</label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Actor, resource, or field"
          />
        </div>
        <div data-custd-field="">
          <label htmlFor={actionId}>Action</label>
          <input
            id={actionId}
            type="text"
            value={actionFilter}
            onChange={(event) => setActionFilter(event.target.value)}
            placeholder="e.g. member.invited"
          />
        </div>
        <div data-custd-field="">
          <label htmlFor={outcomeId}>Outcome</label>
          <select id={outcomeId} value={outcomeFilter} onChange={(event) => setOutcomeFilter(event.target.value)}>
            <option value="">All outcomes</option>
            {outcomes.map((outcome) => (
              <option key={outcome} value={outcome}>
                {outcome}
              </option>
            ))}
          </select>
        </div>
      </search>

      {error && (
        <p role="alert" data-custd-alert="error">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status" data-custd-loading="">
          Loading audit events…
        </p>
      ) : visibleEvents.length === 0 ? (
        <p data-custd-empty="">No audit events match the current filter.</p>
      ) : (
        <div data-custd-table-wrap="">
          <table data-custd-table="">
            <thead>
              <tr>
                <th scope="col">Timestamp</th>
                <th scope="col">Action</th>
                <th scope="col">Actor</th>
                <th scope="col">Resource</th>
                <th scope="col">Outcome</th>
                <th scope="col">Changed fields</th>
              </tr>
            </thead>
            <tbody>
              {visibleEvents.map((event) => (
                <tr key={event.eventId}>
                  <td>{event.occurredAt}</td>
                  <td>
                    <code data-custd-code="">{event.action}</code>
                  </td>
                  <td>{event.actorSubject}</td>
                  <td>{event.resourceId ? `${event.resourceType}/${event.resourceId}` : event.resourceType}</td>
                  <td>
                    <span data-custd-badge={event.outcome === "success" ? "success" : "warning"}>{event.outcome}</span>
                  </td>
                  <td>{event.changedFields?.length ? event.changedFields.join(", ") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
