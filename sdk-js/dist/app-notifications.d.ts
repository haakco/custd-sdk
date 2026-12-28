import { type ApiRequester, type RequestOptions } from "./request.js";
/** App notification cancel request. */
export type CancelAppNotificationRequest = {
    sourceKey: string;
};
/** App notification cancel result. */
export type CancelAppNotificationResult = {
    messageUuid: string;
    deliveryUuid: string;
    sourceKey: string;
    state: string;
    cancelledAt: string;
};
/** App notification send request. */
export type SendAppNotificationRequest = {
    templateKey: string;
    sourceKey: string;
    recipientEmail?: string;
    recipientPhone?: string;
    scheduledAt?: string;
    /** Values for the template's declared variables, by name. */
    variables?: Record<string, unknown>;
    version?: number;
};
/** App notification send result. */
export type SendAppNotificationResult = {
    messageUuid: string;
    deliveryUuid: string;
    sourceKey: string;
    channel: string;
    templateKey: string;
    templateVersion: number;
    state: string;
    scheduledAt?: string;
};
/** App notification status. */
export type AppNotificationDeliveryStatus = {
    messageUuid: string;
    deliveryUuid: string;
    sourceKey: string;
    environmentId: string;
    channel: string;
    state: string;
    attemptCount: number;
    createdAt: string;
    updatedAt: string;
    attempts?: AppNotificationDeliveryAttempt[];
    bouncedAt?: string;
    cancelledAt?: string;
    failureReason?: string;
    lastErrorClass?: string;
    lastProviderStatus?: number;
    nextAction?: string;
    providerDeliveryStatus?: string;
    providerMessageId?: string;
    providerReceiptAt?: string;
    scheduledAt?: string;
    sentAt?: string;
    terminalAt?: string;
};
/** App notification template. */
export type AppNotificationTemplate = {
    templateKey: string;
    version: number;
    channel: string;
    bodyTemplate: string;
    declaredVariables: string[];
    id: string;
    projectId: string;
    environmentId: string;
    digestSha256: string;
    createdAt: string;
    htmlTemplate?: string;
    subjectTemplate?: string;
};
/** App sms provider view. */
export type AppSmsProviderView = {
    providerSlug: string;
    secretId: string;
    apiBaseUrl: string;
    rateLimitPerMinute: number;
    dailyCap: number;
    enabled: boolean;
    id: string;
    projectId: string;
    environmentId: string;
    createdAt: string;
    updatedAt: string;
    /** Secret: never log it. */
    callbackToken?: string;
    senderId?: string;
};
/** App template preview request. */
export type PreviewAppNotificationTemplateRequest = {
    templateKey?: string;
    /** Values for the template's declared variables, by name. */
    variables?: Record<string, unknown>;
    version?: number;
};
/** Captured message. */
export type CapturedMessage = {
    id: string;
    environmentId: string;
    channel: string;
    recipient: string;
    createdAt: string;
    expiresAt: string;
    attachments?: CapturedMessageAttachment[];
    body?: string;
    headers?: Record<string, unknown>;
    htmlBody?: string;
    metadata?: Record<string, unknown>;
    sender?: string;
    sourceKey?: string;
    subject?: string;
    templateKey?: string;
    textBody?: string;
};
/** Captured message attachment. */
export type CapturedMessageAttachment = {
    filename: string;
    contentType: string;
    sizeBytes: number;
};
/** Clear captured messages result. */
export type ClearCapturedMessagesResult = {
    deletedCount: number;
};
/** Create app template request. */
export type CreateAppNotificationTemplateRequest = {
    templateKey: string;
    channel: string;
    bodyTemplate: string;
    declaredVariables: string[];
    htmlTemplate?: string;
    subjectTemplate?: string;
};
/** Create webhook request. */
export type CreateWebhookRequest = {
    url: string;
    events: string[];
    enabled?: boolean;
};
/** Create webhook response. */
export type CreateWebhookResponse = {
    /** Secret: never log it. */
    signingSecret: string;
    id: string;
    environmentId: string;
    organisationId: string;
    url: string;
    events: string[];
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
};
/** Customer webhook. */
export type CustomerWebhook = {
    id: string;
    environmentId: string;
    organisationId: string;
    url: string;
    events: string[];
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
};
/** Delivery attempt. */
export type AppNotificationDeliveryAttempt = {
    attemptNumber: number;
    outcome: string;
    durationMs: number;
    attemptedAt: string;
    errorClass?: string;
    providerStatus?: number;
};
/** Durable job. */
export type DurableJob = {
    id: string;
    environmentId: string;
    createdAt: string;
    updatedAt: string;
    jobKey: string;
    targetUrl: string;
    status: string;
    attempts: number;
    maxAttempts: number;
    runAfter: string;
    completedAt?: string;
    idempotencyKey?: string;
    lastError?: string;
    organisationId?: string;
    output?: Record<string, unknown>;
    payload?: Record<string, unknown>;
};
/** Emit webhook request. */
export type EmitWebhookRequest = {
    eventType: string;
    payload: Record<string, unknown>;
    eventId?: string;
};
/** Emit webhook response. */
export type EmitWebhookResponse = {
    eventId: string;
    matchedCount: number;
    deliveries: WebhookDelivery[];
};
/** Enqueue job request. */
export type EnqueueJobRequest = {
    jobKey: string;
    targetUrl: string;
    idempotencyKey?: string;
    maxAttempts?: number;
    organisationId?: string;
    payload?: Record<string, unknown>;
    runAfter?: string;
};
/** In app notification. */
export type InAppNotification = {
    id: string;
    environmentId: string;
    recipientSubject: string;
    eventKey: string;
    title: string;
    body: string;
    urgent: boolean;
    createdAt: string;
    actionUrl?: string;
    archivedAt?: string;
    metadata?: Record<string, unknown>;
    organisationId?: string;
    readAt?: string;
};
/** Inbox response. */
export type InboxResponse = {
    items: InAppNotification[];
    unreadCount: number;
};
/** List app templates response. */
export type ListAppNotificationTemplatesResponse = {
    templates: AppNotificationTemplate[];
};
/** Optional channel filter. */
export type ListCapturedMessagesChannel = "email" | "sms";
/** List captured messages response. */
export type ListCapturedMessagesResponse = {
    messages: CapturedMessage[];
};
/** List deliveries response. */
export type ListDeliveriesResponse = {
    deliveries: WebhookDelivery[];
};
/** Optional status filter. */
export type ListDurableJobsStatus = "queued" | "running" | "completed" | "needs_attention" | "cancelled";
/** List jobs response. */
export type ListJobsResponse = {
    jobs: DurableJob[];
};
/** List webhooks response. */
export type ListWebhooksResponse = {
    webhooks: CustomerWebhook[];
};
/** Mark all read request. */
export type MarkAllReadRequest = {
    organisationId?: string;
};
/** Mark all read result. */
export type MarkAllReadResult = {
    updatedCount: number;
    readAt: string;
};
/** Mark read result. */
export type MarkReadResult = {
    notificationId: string;
    readAt: string;
};
/** Notification preferences. */
export type NotificationPreferences = {
    environmentId: string;
    recipientSubject: string;
    locale: string;
    channelPrefs: Record<string, boolean>;
    updatedAt: string;
    quietHoursEnabled: boolean;
    timezone: string;
    quietHoursEnd?: string;
    quietHoursStart?: string;
};
/** Notify attempt. */
export type NotifyAttempt = {
    channel: string;
    outcome: string;
    deliveryId?: string;
    reason?: string;
};
/** Notify request. */
export type NotifyRequest = {
    sourceKey: string;
    recipientSubject: string;
    eventKey: string;
    title: string;
    body: string;
    actionUrl?: string;
    channelTemplateKeys?: Record<string, string>;
    metadata?: Record<string, unknown>;
    organisationId?: string;
    preferredChannels?: string[];
    recipientEmail?: string;
    recipientPhone?: string;
    templateKey?: string;
    urgent?: boolean;
    variables?: Record<string, unknown>;
};
/** Notify result. */
export type NotifyResult = {
    status: string;
    attempts: NotifyAttempt[];
    chosenChannel?: string;
    delayedUntil?: string;
    notificationId?: string;
};
/** Rendered app template. */
export type RenderedAppNotificationTemplate = {
    channel: string;
    text: string;
    html?: string;
    subject?: string;
};
/** Rotate signing secret request. */
export type RotateSigningSecretRequest = {
    /** Overwrite even while a previous secret grace window is active. */
    force?: boolean;
    /** Revoke the previous secret immediately (no grace window). */
    revokePrevious?: boolean;
};
/** Signing secret response. */
export type SigningSecretResponse = {
    /** Primary secret for X-Custd-Job-Signature. Secret: never log it. */
    signingSecret: string;
    /** Previous secret during grace window. Secret: never log it. */
    previousSigningSecret?: string;
    /** UTC expiry of previous secret. */
    previousSigningSecretExpiresAt?: string;
};
/** Update preferences request. */
export type UpdatePreferencesRequest = {
    quietHoursEnabled: boolean;
    timezone: string;
    channelPrefs?: Record<string, boolean>;
    locale?: string;
    quietHoursEnd?: string;
    quietHoursStart?: string;
};
/** Update webhook request. */
export type UpdateWebhookRequest = {
    enabled?: boolean;
    events?: string[];
    rotateSecret?: boolean;
    url?: string;
};
/** Update webhook response. */
export type UpdateWebhookResponse = {
    id: string;
    environmentId: string;
    organisationId: string;
    url: string;
    events: string[];
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
    /** Secret: never log it. */
    signingSecret?: string;
};
/** Upsert app sms provider request. */
export type UpsertAppSmsProviderRequest = {
    providerSlug: string;
    secretId: string;
    apiBaseUrl?: string;
    dailyCap?: number;
    enabled?: boolean;
    rateLimitPerMinute?: number;
    rotateCallback?: boolean;
    senderId?: string;
};
/** Webhook delivery. */
export type WebhookDelivery = {
    id: string;
    environmentId: string;
    organisationId: string;
    webhookId: string;
    eventType: string;
    eventId: string;
    status: string;
    attempts: number;
    createdAt: string;
    deliveredAt?: string;
    lastError?: string;
    lastStatusCode?: number;
    nextAttemptAt?: string;
    payload?: Record<string, unknown>;
};
/** What `listCapturedMessages` asks for. */
export type ListCapturedMessagesQuery = {
    /** Optional channel filter. */
    channel?: ListCapturedMessagesChannel;
    /** Optional recipient filter. */
    recipient?: string;
    /** Optional RFC3339 lower bound on createdAt. */
    since?: string;
    /** Maximum messages to return (1-200, default 50). */
    limit?: number;
};
/** What `listRecipientInbox` asks for. */
export type ListRecipientInboxQuery = {
    /** Optional organisation UUID filter. */
    organisationId?: string;
    /** Return only unread notifications when true. */
    unreadOnly?: boolean;
    /** Maximum inbox items to return (1-200, default 50). */
    limit?: number;
};
/** What `listDurableJobs` asks for. */
export type ListDurableJobsQuery = {
    /** Optional status filter. */
    status?: ListDurableJobsStatus;
    /** Optional organisation UUID filter. */
    organisationId?: string;
    /** Optional jobKey filter. */
    jobKey?: string;
    /** Maximum jobs to return (1-200, default 50). */
    limit?: number;
};
/** Notifications an environment sends, their templates, captured messages and text message provider. */
export declare class AppNotificationsClient {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Cancel a scheduled environment notification.
     * @param environmentId Project environment UUID.
     */
    cancelAppNotification(environmentId: string, body: CancelAppNotificationRequest, options?: RequestOptions): Promise<CancelAppNotificationResult>;
    /**
     * List messages captured in a development environment.
     * @param environmentId Development environment UUID.
     */
    listCapturedMessages(environmentId: string, query?: ListCapturedMessagesQuery, options?: RequestOptions): Promise<ListCapturedMessagesResponse>;
    /**
     * Clear all captured messages in a development environment.
     * @param environmentId Project environment UUID.
     */
    clearCapturedMessages(environmentId: string, options?: RequestOptions): Promise<ClearCapturedMessagesResult>;
    /**
     * Get one captured development message.
     * @param environmentId Development environment UUID.
     * @param messageId Captured message UUID.
     */
    getCapturedMessage(environmentId: string, messageId: string, options?: RequestOptions): Promise<CapturedMessage>;
    /**
     * Get environment notification delivery status.
     * @param environmentId Project environment UUID.
     * @param sourceKey Idempotent notification source key.
     */
    getAppNotificationStatus(environmentId: string, sourceKey: string, options?: RequestOptions): Promise<AppNotificationDeliveryStatus>;
    /**
     * List in-app notifications and unread count for a recipient.
     * @param environmentId Project environment UUID.
     * @param recipientSubject Recipient subject identifier.
     */
    listRecipientInbox(environmentId: string, recipientSubject: string, query?: ListRecipientInboxQuery, options?: RequestOptions): Promise<InboxResponse>;
    /**
     * Mark all unread in-app notifications as read for a recipient.
     * @param environmentId Project environment UUID.
     * @param recipientSubject Recipient subject identifier.
     * @param organisationId Optional organisation UUID filter.
     */
    markAllInboxNotificationsRead(environmentId: string, recipientSubject: string, body: MarkAllReadRequest, organisationId?: string, options?: RequestOptions): Promise<MarkAllReadResult>;
    /**
     * Mark one in-app notification as read.
     * @param environmentId Project environment UUID.
     * @param recipientSubject Recipient subject identifier.
     * @param notificationId In-app notification UUID.
     */
    markInboxNotificationRead(environmentId: string, recipientSubject: string, notificationId: string, options?: RequestOptions): Promise<MarkReadResult>;
    /**
     * Enqueue an immediate or delayed durable single-step job.
     * @param environmentId Project environment UUID.
     */
    enqueueDurableJob(environmentId: string, body: EnqueueJobRequest, options?: RequestOptions): Promise<DurableJob>;
    /**
     * List durable jobs for an environment.
     * @param environmentId Project environment UUID.
     */
    listDurableJobs(environmentId: string, query?: ListDurableJobsQuery, options?: RequestOptions): Promise<ListJobsResponse>;
    /**
     * Get the secret that verifies durable job calls.
     * @param environmentId Project environment UUID.
     */
    getDurableJobSigningSecret(environmentId: string, options?: RequestOptions): Promise<SigningSecretResponse>;
    /**
     * Replace the durable job signing secret.
     * @param environmentId Project environment UUID.
     */
    rotateDurableJobSigningSecret(environmentId: string, body?: RotateSigningSecretRequest, options?: RequestOptions): Promise<SigningSecretResponse>;
    /**
     * Get a durable job by ID.
     * @param environmentId Project environment UUID.
     * @param jobId Durable job UUID.
     */
    getDurableJob(environmentId: string, jobId: string, options?: RequestOptions): Promise<DurableJob>;
    /**
     * Cancel a queued or needs_attention durable job.
     * @param environmentId Project environment UUID.
     * @param jobId Durable job UUID.
     */
    cancelDurableJob(environmentId: string, jobId: string, options?: RequestOptions): Promise<DurableJob>;
    /**
     * Reset a needs_attention durable job back to queued immediately.
     * @param environmentId Project environment UUID.
     * @param jobId Durable job UUID.
     */
    retryDurableJob(environmentId: string, jobId: string, options?: RequestOptions): Promise<DurableJob>;
    /**
     * Route a notification to a person honouring preferences, quiet hours, and fallback.
     * @param environmentId Project environment UUID.
     */
    notifyRecipient(environmentId: string, body: NotifyRequest, options?: RequestOptions): Promise<NotifyResult>;
    /**
     * Create an organisation customer webhook and return its signing secret once.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID.
     */
    createCustomerWebhook(environmentId: string, organisationId: string, body: CreateWebhookRequest, options?: RequestOptions): Promise<CreateWebhookResponse>;
    /**
     * List customer webhooks for an organisation.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID.
     */
    listCustomerWebhooks(environmentId: string, organisationId: string, options?: RequestOptions): Promise<ListWebhooksResponse>;
    /**
     * Re-queue a customer webhook delivery immediately.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID.
     * @param deliveryId Customer webhook delivery UUID.
     */
    replayCustomerWebhookDelivery(environmentId: string, organisationId: string, deliveryId: string, options?: RequestOptions): Promise<WebhookDelivery>;
    /**
     * Emit a signed event to matching enabled organisation customer webhooks.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID.
     */
    emitCustomerWebhookEvent(environmentId: string, organisationId: string, body: EmitWebhookRequest, options?: RequestOptions): Promise<EmitWebhookResponse>;
    /**
     * Update a customer webhook or rotate its signing secret.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID.
     * @param webhookId Customer webhook UUID.
     */
    updateCustomerWebhook(environmentId: string, organisationId: string, webhookId: string, body: UpdateWebhookRequest, options?: RequestOptions): Promise<UpdateWebhookResponse>;
    /**
     * Delete an organisation customer webhook.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID.
     * @param webhookId Customer webhook UUID.
     */
    deleteCustomerWebhook(environmentId: string, organisationId: string, webhookId: string, options?: RequestOptions): Promise<void>;
    /**
     * List durable deliveries for one customer webhook.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID.
     * @param webhookId Customer webhook UUID.
     * @param limit Maximum deliveries to return (1-200, default 50).
     */
    listCustomerWebhookDeliveries(environmentId: string, organisationId: string, webhookId: string, limit?: number, options?: RequestOptions): Promise<ListDeliveriesResponse>;
    /**
     * Get a recipient's notification preferences and quiet hours.
     * @param environmentId Project environment UUID.
     * @param recipientSubject Recipient subject identifier.
     */
    getNotificationPreferences(environmentId: string, recipientSubject: string, options?: RequestOptions): Promise<NotificationPreferences>;
    /**
     * Update a recipient's notification preferences and quiet hours.
     * @param environmentId Project environment UUID.
     * @param recipientSubject Recipient subject identifier.
     */
    updateNotificationPreferences(environmentId: string, recipientSubject: string, body: UpdatePreferencesRequest, options?: RequestOptions): Promise<NotificationPreferences>;
    /**
     * Preview rendering a notification template.
     * @param environmentId Project environment UUID.
     */
    previewAppNotificationTemplate(environmentId: string, body: PreviewAppNotificationTemplateRequest, options?: RequestOptions): Promise<RenderedAppNotificationTemplate>;
    /**
     * Send or schedule an environment notification.
     * @param environmentId Project environment UUID.
     */
    sendAppNotification(environmentId: string, body: SendAppNotificationRequest, options?: RequestOptions): Promise<SendAppNotificationResult>;
    /**
     * Get BulkSMS provider settings for an environment.
     * @param environmentId Project environment UUID.
     */
    getAppSmsProvider(environmentId: string, options?: RequestOptions): Promise<AppSmsProviderView>;
    /**
     * Configure BulkSMS provider settings for an environment.
     * @param environmentId Project environment UUID.
     */
    upsertAppSmsProvider(environmentId: string, body: UpsertAppSmsProviderRequest, options?: RequestOptions): Promise<AppSmsProviderView>;
    /**
     * Create an immutable notification template version.
     * @param environmentId Project environment UUID.
     */
    createAppNotificationTemplate(environmentId: string, body: CreateAppNotificationTemplateRequest, options?: RequestOptions): Promise<AppNotificationTemplate>;
    /**
     * List notification templates for an environment.
     * @param environmentId Project environment UUID.
     */
    listAppNotificationTemplates(environmentId: string, options?: RequestOptions): Promise<ListAppNotificationTemplatesResponse>;
    /**
     * Get a notification template.
     * @param environmentId Project environment UUID.
     * @param templateKey Template key.
     * @param version Optional immutable template version; omit for latest.
     */
    getAppNotificationTemplate(environmentId: string, templateKey: string, version?: number, options?: RequestOptions): Promise<AppNotificationTemplate>;
    /**
     * Preview rendering a notification template by key.
     * @param environmentId Project environment UUID.
     * @param templateKey Template key.
     */
    previewAppNotificationTemplateByKey(environmentId: string, templateKey: string, body: PreviewAppNotificationTemplateRequest, options?: RequestOptions): Promise<RenderedAppNotificationTemplate>;
    /**
     * Get a specific notification template version.
     * @param environmentId Project environment UUID.
     * @param templateKey Template key.
     * @param version Immutable template version number.
     */
    getAppNotificationTemplateVersion(environmentId: string, templateKey: string, version: number, options?: RequestOptions): Promise<AppNotificationTemplate>;
}
