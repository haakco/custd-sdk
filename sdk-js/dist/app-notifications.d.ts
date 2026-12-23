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
    appSlug: string;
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
    appSlug: string;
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
    appSlug: string;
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
/** Create app template request. */
export type CreateAppNotificationTemplateRequest = {
    templateKey: string;
    channel: string;
    bodyTemplate: string;
    declaredVariables: string[];
    htmlTemplate?: string;
    subjectTemplate?: string;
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
/** List app templates response. */
export type ListAppNotificationTemplatesResponse = {
    templates: AppNotificationTemplate[];
};
/** Rendered app template. */
export type RenderedAppNotificationTemplate = {
    channel: string;
    text: string;
    html?: string;
    subject?: string;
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
/** Notifications an application sends, their templates and text message provider. */
export declare class AppNotificationsClient {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Cancel a scheduled app notification.
     * @param slug Hosted app slug.
     */
    cancelAppNotification(slug: string, body: CancelAppNotificationRequest, options?: RequestOptions): Promise<CancelAppNotificationResult>;
    /**
     * Get app notification delivery status.
     * @param slug Hosted app slug.
     * @param sourceKey Idempotent app notification source key.
     */
    getAppNotificationStatus(slug: string, sourceKey: string, options?: RequestOptions): Promise<AppNotificationDeliveryStatus>;
    /**
     * Preview rendering an app notification template.
     * @param slug Hosted app slug.
     */
    previewAppNotificationTemplate(slug: string, body: PreviewAppNotificationTemplateRequest, options?: RequestOptions): Promise<RenderedAppNotificationTemplate>;
    /**
     * Send or schedule an app notification.
     * @param slug Hosted app slug.
     */
    sendAppNotification(slug: string, body: SendAppNotificationRequest, options?: RequestOptions): Promise<SendAppNotificationResult>;
    /**
     * Get BulkSMS provider settings for an app.
     * @param slug Hosted app slug.
     */
    getAppSmsProvider(slug: string, options?: RequestOptions): Promise<AppSmsProviderView>;
    /**
     * Configure BulkSMS provider settings for an app.
     * @param slug Hosted app slug.
     */
    upsertAppSmsProvider(slug: string, body: UpsertAppSmsProviderRequest, options?: RequestOptions): Promise<AppSmsProviderView>;
    /**
     * Create an immutable app notification template version.
     * @param slug Hosted app slug.
     */
    createAppNotificationTemplate(slug: string, body: CreateAppNotificationTemplateRequest, options?: RequestOptions): Promise<AppNotificationTemplate>;
    /**
     * List app notification templates.
     * @param slug Hosted app slug.
     */
    listAppNotificationTemplates(slug: string, options?: RequestOptions): Promise<ListAppNotificationTemplatesResponse>;
    /**
     * Get an app notification template.
     * @param slug Hosted app slug.
     * @param templateKey Template key.
     * @param version Optional immutable template version; omit for latest.
     */
    getAppNotificationTemplate(slug: string, templateKey: string, version?: number, options?: RequestOptions): Promise<AppNotificationTemplate>;
    /**
     * Preview rendering an app notification template by key.
     * @param slug Hosted app slug.
     * @param templateKey Template key.
     */
    previewAppNotificationTemplateByKey(slug: string, templateKey: string, body: PreviewAppNotificationTemplateRequest, options?: RequestOptions): Promise<RenderedAppNotificationTemplate>;
    /**
     * Get a specific app notification template version.
     * @param slug Hosted app slug.
     * @param templateKey Template key.
     * @param version Immutable template version number.
     */
    getAppNotificationTemplateVersion(slug: string, templateKey: string, version: number, options?: RequestOptions): Promise<AppNotificationTemplate>;
}
