/**
 * Notification webhooks and their deliveries. A signing secret is returned only on create and rotate: store
 * it and never log it.
 */
import { type AdminRequester } from "./admin-request.js";
/**
 * Notification delivery attempt.
 */
export type NotificationDeliveryAttempt = {
    attemptNumber: number;
    outcome: string;
    durationMs: number;
    attemptedAt: string;
    errorClass?: string;
    providerStatus?: number;
};
/**
 * Notification delivery replay request.
 */
export type NotificationDeliveryReplayRequest = {
    /** Why the delivery is replayed; recorded in the audit log. */
    reason: string;
};
/**
 * Notification delivery status.
 */
export type NotificationDeliveryStatus = {
    messageUuid: string;
    deliveryUuid: string;
    templateId: string;
    channel: string;
    state: string;
    attemptCount: number;
    createdAt: string;
    updatedAt: string;
    attempts?: NotificationDeliveryAttempt[];
    bouncedAt?: string;
    cancelledAt?: string;
    failureReason?: string;
    /** Hosting submission acceptance. Remote outcomes appear in the email delivery report. */
    hostingAcceptance?: NotificationHostingAcceptance;
    lastErrorClass?: string;
    lastProviderStatus?: number;
    nextAction?: string;
    nextAttemptAt?: string;
    providerDeliveryStatus?: string;
    providerMessageId?: string;
    providerReceiptAt?: string;
    sentAt?: string;
    terminalAt?: string;
};
/**
 * Notification hosting acceptance.
 */
export type NotificationHostingAcceptance = {
    messageId: string;
    acceptedAt: string;
    recipientIds: string[];
};
/**
 * Adds a webhook subscription to a company.
 */
export type NotificationWebhookCreateRequest = {
    /** Company that owns the subscription. */
    companySlug: string;
    /** Name shown to administrators, at most 120 bytes. */
    name: string;
    /** HTTPS address to send to; for slack, the Slack incoming-webhook URL. */
    endpoint: string;
    /** Whether to send events from the start. */
    enabled: boolean;
    /** App whose events are sent; needs eventTypes and kind webhook. */
    appSlug?: string;
    /** Environment UUID whose events are sent; needs eventTypes and kind webhook. */
    environmentId?: string;
    /** Event types to send; required with appSlug or environmentId, refused without. */
    eventTypes?: string[];
    /** Defaults to webhook. */
    kind?: NotificationWebhookKind;
};
/**
 * Turns a webhook subscription on or off.
 */
export type NotificationWebhookEnabledRequest = {
    /** True sends events; false stops them and keeps the subscription. */
    enabled: boolean;
};
/**
 * How a subscription is delivered: webhook posts signed JSON, slack posts to a Slack incoming webhook.
 */
export type NotificationWebhookKind = "webhook" | "slack";
/**
 * The webhook subscriptions of a company.
 */
export type NotificationWebhookListResponse = {
    /** The company's webhook subscriptions. */
    subscriptions: NotificationWebhookSubscription[];
};
/**
 * A webhook subscription with its new signing secret, which is not shown again.
 */
export type NotificationWebhookSecret = {
    /** Shown once; empty for a Slack subscription, whose URL is its secret. */
    signingSecret: string;
    /** Subscription UUID. */
    uuid: string;
    /** Name shown to administrators. */
    name: string;
    /** How the subscription is delivered. */
    kind: NotificationWebhookKind;
    /** HTTPS address events are sent to; only a hint of it for slack. */
    endpoint: string;
    /** Whether events are sent. */
    enabled: boolean;
    /** When the subscription was created. */
    createdAt: string;
    /** When the subscription last changed. */
    updatedAt: string;
    /** App whose events are sent; needs eventTypes and kind webhook. */
    appSlug?: string;
    /** Environment UUID whose events are sent; needs eventTypes and kind webhook. */
    environmentId?: string;
    /** Event types to send; required with appSlug or environmentId, refused without. */
    eventTypes?: string[];
};
/**
 * One webhook subscription of a company.
 */
export type NotificationWebhookSubscription = {
    /** Subscription UUID. */
    uuid: string;
    /** Name shown to administrators. */
    name: string;
    /** How the subscription is delivered. */
    kind: NotificationWebhookKind;
    /** HTTPS address events are sent to; only a hint of it for slack. */
    endpoint: string;
    /** Whether events are sent. */
    enabled: boolean;
    /** When the subscription was created. */
    createdAt: string;
    /** When the subscription last changed. */
    updatedAt: string;
    /** App whose events are sent; needs eventTypes and kind webhook. */
    appSlug?: string;
    /** Environment UUID whose events are sent; needs eventTypes and kind webhook. */
    environmentId?: string;
    /** Event types to send; required with appSlug or environmentId, refused without. */
    eventTypes?: string[];
};
/** Narrows a subscription to one app or environment and a set of event types. */
export type NotificationWebhookScope = Pick<NotificationWebhookSubscription, "appSlug" | "environmentId" | "eventTypes">;
/**
 * Notification webhooks and their deliveries. A signing secret is returned only on create and rotate: store
 * it and never log it.
 */
export declare class NotificationWebhookAdminClient {
    private readonly request;
    constructor(request: AdminRequester);
    /** Create notification webhook. */
    create(body: NotificationWebhookCreateRequest): Promise<NotificationWebhookSecret>;
    /** List notification webhooks. */
    list(companySlug?: string): Promise<NotificationWebhookListResponse>;
    /** Update notification webhook. */
    setEnabled(uuid: string, enabled: boolean, companySlug?: string): Promise<NotificationWebhookSubscription>;
    /** Delete notification webhook. */
    delete(uuid: string, companySlug?: string): Promise<void>;
    /** Rotate notification webhook secret. */
    rotateSecret(uuid: string, companySlug?: string): Promise<NotificationWebhookSecret>;
    /** Get notification delivery. */
    getDelivery(uuid: string, companySlug?: string): Promise<NotificationDeliveryStatus>;
    /** Replay notification delivery. */
    replay(uuid: string, body: NotificationDeliveryReplayRequest, companySlug?: string): Promise<void>;
}
