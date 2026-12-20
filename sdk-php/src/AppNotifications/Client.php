<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

use HaakCo\Custd\Admin\ApiHttp;

/**
 * Client for Custd App Notifications API (/v1/app-notifications/{slug}/...).
 * Paths are mounted directly at the server root, not under /api/v1.
 */
final class Client
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** Create an immutable app notification template version. */
    public function createAppNotificationTemplate(
        string $slug,
        CreateTemplateRequest $request,
    ): NotificationTemplate {
        return NotificationTemplate::fromPayload($this->http->object(
            'POST',
            self::appPath($slug) . '/templates',
            [],
            $request->serialise(),
        ));
    }

    /** List app notification templates. */
    public function listAppNotificationTemplates(string $slug): NotificationTemplateListResponse
    {
        return NotificationTemplateListResponse::fromPayload($this->http->object(
            'GET',
            self::appPath($slug) . '/templates',
        ));
    }

    /** Get an app notification template (latest version when version is omitted). */
    public function getAppNotificationTemplate(
        string $slug,
        string $templateKey,
        ?int $version = null,
    ): NotificationTemplate {
        return NotificationTemplate::fromPayload($this->http->object(
            'GET',
            self::appPath($slug) . '/templates/' . rawurlencode($templateKey),
            ['version' => $version],
        ));
    }

    /** Get a specific immutable version of an app notification template. */
    public function getAppNotificationTemplateVersion(
        string $slug,
        string $templateKey,
        int $version,
    ): NotificationTemplate {
        return NotificationTemplate::fromPayload($this->http->object(
            'GET',
            self::appPath($slug) . '/templates/' . rawurlencode($templateKey) . '/versions/' . rawurlencode((string) $version),
        ));
    }

    /** Preview rendering an app notification template. */
    public function previewAppNotificationTemplate(
        string $slug,
        TemplatePreviewRequest $request,
    ): RenderedTemplate {
        return RenderedTemplate::fromPayload($this->http->object(
            'POST',
            self::appPath($slug) . '/preview',
            [],
            $request->serialise(),
        ));
    }

    /** Preview rendering an app notification template addressed by template key. */
    public function previewAppNotificationTemplateByKey(
        string $slug,
        string $templateKey,
        TemplatePreviewRequest $request,
    ): RenderedTemplate {
        return RenderedTemplate::fromPayload($this->http->object(
            'POST',
            self::appPath($slug) . '/templates/' . rawurlencode($templateKey) . '/preview',
            [],
            $request->serialise(),
        ));
    }

    /** Get SMS provider settings for an app. */
    public function getAppSmsProvider(string $slug): SmsProviderView
    {
        return SmsProviderView::fromPayload($this->http->object(
            'GET',
            self::appPath($slug) . '/sms-provider',
        ));
    }

    /** Configure or update SMS provider settings for an app. */
    public function upsertAppSmsProvider(
        string $slug,
        UpsertSmsProviderRequest $request,
    ): SmsProviderView {
        return SmsProviderView::fromPayload($this->http->object(
            'PUT',
            self::appPath($slug) . '/sms-provider',
            [],
            $request->serialise(),
        ));
    }

    /** Send or schedule an app notification. */
    public function sendAppNotification(
        string $slug,
        SendNotificationRequest $request,
    ): SendNotificationResult {
        return SendNotificationResult::fromPayload($this->http->object(
            'POST',
            self::appPath($slug) . '/send',
            [],
            $request->serialise(),
        ));
    }

    /** Cancel a scheduled app notification by source key. */
    public function cancelAppNotification(
        string $slug,
        CancelNotificationRequest $request,
    ): CancelNotificationResult {
        return CancelNotificationResult::fromPayload($this->http->object(
            'POST',
            self::appPath($slug) . '/cancel',
            [],
            $request->serialise(),
        ));
    }

    /** Read delivery status for an app notification by source key. */
    public function getAppNotificationStatus(
        string $slug,
        string $sourceKey,
    ): NotificationDeliveryStatus {
        return NotificationDeliveryStatus::fromPayload($this->http->object(
            'GET',
            self::appPath($slug) . '/deliveries/' . rawurlencode($sourceKey),
        ));
    }

    private static function appPath(string $slug): string
    {
        return '/v1/app-notifications/' . rawurlencode($slug);
    }
}
