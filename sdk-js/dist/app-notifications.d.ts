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
/** Campaign confirmation queued. */
export type CampaignConfirmationQueued = {
    queued: boolean;
};
/** Campaign confirmation request. */
export type CampaignConfirmationRequest = {
    /** The address to send the confirmation link to. At most 254 characters. */
    email: string;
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
/** Optional channel filter. */
export type ListCapturedMessagesChannel = "email" | "sms";
/** List captured messages response. */
export type ListCapturedMessagesResponse = {
    messages: CapturedMessage[];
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
/** Notifications an environment sends, their templates, captured messages and text message provider. */
export declare class AppNotificationsClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Email one person a link to confirm campaign mail. */
    requestCampaignConfirmation(companySlug: string, body: CampaignConfirmationRequest, options?: RequestOptions): Promise<CampaignConfirmationQueued>;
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
