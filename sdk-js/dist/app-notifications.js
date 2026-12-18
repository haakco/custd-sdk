/**
 * App-scoped transactional email/SMS templates, provider configuration, and delivery tracking.
 * Routes sit at `/v1/app-notifications/{slug}/*` on the server root (not under `/api/v1`).
 */
export class AppNotificationsClient {
    constructor(rootRequest) {
        this.rootRequest = rootRequest;
    }
    /** Create an immutable app notification template version. */
    createAppNotificationTemplate(slug, request, options) {
        return this.rootRequest("POST", `${appNotificationsPath(slug)}/templates`, request, options);
    }
    /** List app notification templates. */
    listAppNotificationTemplates(slug, options) {
        return this.rootRequest("GET", `${appNotificationsPath(slug)}/templates`, undefined, options);
    }
    /** Get an app notification template (latest version when `version` is omitted). */
    getAppNotificationTemplate(slug, templateKey, version, options) {
        const query = version !== undefined ? `?version=${encodeURIComponent(String(version))}` : "";
        return this.rootRequest("GET", `${appNotificationsPath(slug)}/templates/${encodeURIComponent(templateKey)}${query}`, undefined, options);
    }
    /** Get a specific immutable app notification template version. */
    getAppNotificationTemplateVersion(slug, templateKey, version, options) {
        return this.rootRequest("GET", `${appNotificationsPath(slug)}/templates/${encodeURIComponent(templateKey)}/versions/${encodeURIComponent(String(version))}`, undefined, options);
    }
    /** Preview rendering an app notification template. */
    previewAppNotificationTemplate(slug, request, options) {
        return this.rootRequest("POST", `${appNotificationsPath(slug)}/preview`, request, options);
    }
    /** Preview rendering an app notification template identified by templateKey. */
    previewAppNotificationTemplateByKey(slug, templateKey, request, options) {
        return this.rootRequest("POST", `${appNotificationsPath(slug)}/templates/${encodeURIComponent(templateKey)}/preview`, request, options);
    }
    /** Get SMS provider settings for an app. */
    getAppSmsProvider(slug, options) {
        return this.rootRequest("GET", `${appNotificationsPath(slug)}/sms-provider`, undefined, options);
    }
    /** Configure SMS provider settings for an app. */
    upsertAppSmsProvider(slug, request, options) {
        return this.rootRequest("PUT", `${appNotificationsPath(slug)}/sms-provider`, request, options);
    }
    /** Send or schedule an app notification. */
    sendAppNotification(slug, request, options) {
        return this.rootRequest("POST", `${appNotificationsPath(slug)}/send`, request, options);
    }
    /** Cancel a scheduled app notification by sourceKey. */
    cancelAppNotification(slug, request, options) {
        return this.rootRequest("POST", `${appNotificationsPath(slug)}/cancel`, request, options);
    }
    /** Get app notification delivery status by sourceKey. */
    getAppNotificationStatus(slug, sourceKey, options) {
        return this.rootRequest("GET", `${appNotificationsPath(slug)}/deliveries/${encodeURIComponent(sourceKey)}`, undefined, options);
    }
}
export function appNotificationsPath(slug) {
    return `/v1/app-notifications/${encodeURIComponent(slug)}`;
}
