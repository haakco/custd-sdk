import { type AppEndpointOptions } from "./app-endpoint.js";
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
export declare const CUSTD_DEFAULT_API_KEY_SCOPES: readonly string[];
export declare function createApiKeyHandlers(baseEndpoint?: string, options?: AppEndpointOptions): CustdApiKeyHandlers;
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
export declare function CustdApiKeyManager({ keys: providedKeys, loadKeys, endpoint, endpointOptions, availableScopes, onCreateKey, onRevokeKey, title, className, }: CustdApiKeyManagerProps): import("react").JSX.Element;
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
export declare const CUSTD_DEFAULT_WEBHOOK_EVENTS: readonly string[];
export declare function createWebhookHandlers(baseEndpoint?: string, options?: AppEndpointOptions): CustdWebhookHandlers;
export type CustdWebhookManagerProps = {
    webhooks?: CustdWebhookEndpoint[];
    deliveriesByWebhookId?: Record<string, CustdWebhookDelivery[]>;
    loadWebhooks?: () => Promise<CustdWebhookEndpoint[]>;
    loadDeliveries?: (webhookId: string) => Promise<CustdWebhookDelivery[]>;
    endpoint?: string;
    endpointOptions?: AppEndpointOptions;
    availableEvents?: readonly string[];
    onCreateWebhook?: (input: CustdCreateWebhookInput) => Promise<CustdWebhookEndpoint>;
    onUpdateWebhook?: (webhookId: string, input: CustdUpdateWebhookInput) => Promise<CustdWebhookEndpoint | undefined> | Promise<void>;
    onDeleteWebhook?: (webhookId: string) => Promise<void>;
    onReplayDelivery?: (webhookId: string, deliveryId: string) => Promise<CustdWebhookDelivery | undefined> | Promise<void>;
    title?: string;
    className?: string;
};
export declare function CustdWebhookManager({ webhooks: providedWebhooks, deliveriesByWebhookId: providedDeliveries, loadWebhooks, loadDeliveries, endpoint, endpointOptions, availableEvents, onCreateWebhook, onUpdateWebhook, onDeleteWebhook, onReplayDelivery, title, className, }: CustdWebhookManagerProps): import("react").JSX.Element;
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
export declare function createAuditLogFetcher(endpoint?: string, options?: AppEndpointOptions): (filter: CustdAuditFilter) => Promise<CustdAuditEvent[]>;
export type CustdAuditLogViewerProps = {
    events?: CustdAuditEvent[];
    loadEvents?: (filter: CustdAuditFilter) => Promise<CustdAuditEvent[]>;
    endpoint?: string;
    endpointOptions?: AppEndpointOptions;
    title?: string;
    className?: string;
};
export declare function CustdAuditLogViewer({ events: providedEvents, loadEvents, endpoint, endpointOptions, title, className, }: CustdAuditLogViewerProps): import("react").JSX.Element;
