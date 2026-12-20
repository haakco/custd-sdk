import type { RequestOptions } from "./index.js";

type RootRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

export type AppNotificationTemplate = {
  id: string;
  appSlug: string;
  projectId: string;
  environmentId: string;
  templateKey: string;
  version: number;
  channel: string;
  subjectTemplate?: string;
  htmlTemplate?: string;
  bodyTemplate: string;
  declaredVariables: string[];
  digestSha256: string;
  createdAt: string;
};

export type ListAppNotificationTemplatesResponse = {
  templates: AppNotificationTemplate[];
};

export type CreateAppNotificationTemplateRequest = {
  templateKey: string;
  channel: string;
  subjectTemplate?: string;
  htmlTemplate?: string;
  bodyTemplate: string;
  declaredVariables: string[];
};

export type PreviewAppNotificationTemplateRequest = {
  templateKey?: string;
  version?: number;
  variables?: Record<string, unknown>;
};

export type RenderedAppNotificationTemplate = {
  channel: string;
  subject?: string;
  html?: string;
  text: string;
};

export type UpsertAppSmsProviderRequest = {
  providerSlug: string;
  secretId: string;
  apiBaseUrl?: string;
  senderId?: string;
  rateLimitPerMinute?: number;
  dailyCap?: number;
  enabled?: boolean;
  rotateCallback?: boolean;
};

/** SMS provider configuration view. Never log `callbackToken`. */
export type AppSmsProviderView = {
  id: string;
  appSlug: string;
  projectId: string;
  environmentId: string;
  providerSlug: string;
  secretId: string;
  apiBaseUrl: string;
  callbackToken?: string;
  senderId?: string;
  rateLimitPerMinute: number;
  dailyCap: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SendAppNotificationRequest = {
  templateKey: string;
  sourceKey: string;
  version?: number;
  recipientEmail?: string;
  recipientPhone?: string;
  variables?: Record<string, unknown>;
  scheduledAt?: string;
};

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

export type CancelAppNotificationRequest = {
  sourceKey: string;
};

export type CancelAppNotificationResult = {
  messageUuid: string;
  deliveryUuid: string;
  sourceKey: string;
  state: string;
  cancelledAt: string;
};

export type AppNotificationDeliveryStatus = {
  messageUuid: string;
  deliveryUuid: string;
  sourceKey: string;
  appSlug: string;
  channel: string;
  state: string;
  attemptCount: number;
  scheduledAt?: string;
  sentAt?: string;
  cancelledAt?: string;
  terminalAt?: string;
  providerMessageId?: string;
  providerReceiptAt?: string;
  failureReason?: string;
  lastErrorClass?: string;
  createdAt: string;
  updatedAt: string;
};

/**
 * App-scoped transactional email/SMS templates, provider configuration, and delivery tracking.
 * Routes sit at `/v1/app-notifications/{slug}/*` on the server root (not under `/api/v1`).
 */
export class AppNotificationsClient {
  constructor(private readonly rootRequest: RootRequester) {}

  /** Create an immutable app notification template version. */
  createAppNotificationTemplate(
    slug: string,
    request: CreateAppNotificationTemplateRequest,
    options?: RequestOptions,
  ): Promise<AppNotificationTemplate> {
    return this.rootRequest<AppNotificationTemplate>(
      "POST",
      `${appNotificationsPath(slug)}/templates`,
      request,
      options,
    );
  }

  /** List app notification templates. */
  listAppNotificationTemplates(slug: string, options?: RequestOptions): Promise<ListAppNotificationTemplatesResponse> {
    return this.rootRequest<ListAppNotificationTemplatesResponse>(
      "GET",
      `${appNotificationsPath(slug)}/templates`,
      undefined,
      options,
    );
  }

  /** Get an app notification template (latest version when `version` is omitted). */
  getAppNotificationTemplate(
    slug: string,
    templateKey: string,
    version?: number,
    options?: RequestOptions,
  ): Promise<AppNotificationTemplate> {
    const query = version !== undefined ? `?version=${encodeURIComponent(String(version))}` : "";
    return this.rootRequest<AppNotificationTemplate>(
      "GET",
      `${appNotificationsPath(slug)}/templates/${encodeURIComponent(templateKey)}${query}`,
      undefined,
      options,
    );
  }

  /** Get a specific immutable app notification template version. */
  getAppNotificationTemplateVersion(
    slug: string,
    templateKey: string,
    version: number,
    options?: RequestOptions,
  ): Promise<AppNotificationTemplate> {
    return this.rootRequest<AppNotificationTemplate>(
      "GET",
      `${appNotificationsPath(slug)}/templates/${encodeURIComponent(templateKey)}/versions/${encodeURIComponent(String(version))}`,
      undefined,
      options,
    );
  }

  /** Preview rendering an app notification template. */
  previewAppNotificationTemplate(
    slug: string,
    request: PreviewAppNotificationTemplateRequest,
    options?: RequestOptions,
  ): Promise<RenderedAppNotificationTemplate> {
    return this.rootRequest<RenderedAppNotificationTemplate>(
      "POST",
      `${appNotificationsPath(slug)}/preview`,
      request,
      options,
    );
  }

  /** Preview rendering an app notification template identified by templateKey. */
  previewAppNotificationTemplateByKey(
    slug: string,
    templateKey: string,
    request: PreviewAppNotificationTemplateRequest,
    options?: RequestOptions,
  ): Promise<RenderedAppNotificationTemplate> {
    return this.rootRequest<RenderedAppNotificationTemplate>(
      "POST",
      `${appNotificationsPath(slug)}/templates/${encodeURIComponent(templateKey)}/preview`,
      request,
      options,
    );
  }

  /** Get SMS provider settings for an app. */
  getAppSmsProvider(slug: string, options?: RequestOptions): Promise<AppSmsProviderView> {
    return this.rootRequest<AppSmsProviderView>(
      "GET",
      `${appNotificationsPath(slug)}/sms-provider`,
      undefined,
      options,
    );
  }

  /** Configure SMS provider settings for an app. */
  upsertAppSmsProvider(
    slug: string,
    request: UpsertAppSmsProviderRequest,
    options?: RequestOptions,
  ): Promise<AppSmsProviderView> {
    return this.rootRequest<AppSmsProviderView>("PUT", `${appNotificationsPath(slug)}/sms-provider`, request, options);
  }

  /** Send or schedule an app notification. */
  sendAppNotification(
    slug: string,
    request: SendAppNotificationRequest,
    options?: RequestOptions,
  ): Promise<SendAppNotificationResult> {
    return this.rootRequest<SendAppNotificationResult>("POST", `${appNotificationsPath(slug)}/send`, request, options);
  }

  /** Cancel a scheduled app notification by sourceKey. */
  cancelAppNotification(
    slug: string,
    request: CancelAppNotificationRequest,
    options?: RequestOptions,
  ): Promise<CancelAppNotificationResult> {
    return this.rootRequest<CancelAppNotificationResult>(
      "POST",
      `${appNotificationsPath(slug)}/cancel`,
      request,
      options,
    );
  }

  /** Get app notification delivery status by sourceKey. */
  getAppNotificationStatus(
    slug: string,
    sourceKey: string,
    options?: RequestOptions,
  ): Promise<AppNotificationDeliveryStatus> {
    return this.rootRequest<AppNotificationDeliveryStatus>(
      "GET",
      `${appNotificationsPath(slug)}/deliveries/${encodeURIComponent(sourceKey)}`,
      undefined,
      options,
    );
  }
}

export function appNotificationsPath(slug: string): string {
  return `/v1/app-notifications/${encodeURIComponent(slug)}`;
}
