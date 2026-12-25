<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppNotifications\CancelNotificationRequest;
use HaakCo\Custd\AppNotifications\CreateTemplateRequest;
use HaakCo\Custd\AppNotifications\SendNotificationRequest;
use HaakCo\Custd\AppNotifications\TemplatePreviewRequest;
use HaakCo\Custd\AppNotifications\UpsertSmsProviderRequest;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

final class AppNotificationsClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    /** @var list<array{route: string, body: mixed}> */
    private array $calls = [];

    public function testAllElevenOperationsUseRootV1Paths(): void
    {
        $created = $this->client(201, self::fixture('template'))->appNotifications()->createAppNotificationTemplate(
            'meridian',
            new CreateTemplateRequest('appointment_reminder', 'email', 'Your appointment is at {{when}}.', ['title', 'when'], 'Reminder: {{title}}'),
        );
        self::assertSame('appointment_reminder', $created->templateKey);

        $listed = $this->client(200, self::fixture('listTemplatesResponse'))->appNotifications()->listAppNotificationTemplates('meridian');
        self::assertSame([], $listed->templates);

        $fetched = $this->client(200, self::fixture('template'))->appNotifications()->getAppNotificationTemplate('meridian', 'appointment_reminder', 1);
        self::assertSame(1, $fetched->version);

        $version = $this->client(200, self::fixture('template'))->appNotifications()->getAppNotificationTemplateVersion('meridian', 'appointment_reminder', 1);
        self::assertSame('email', $version->channel);

        $preview = $this->client(200, self::fixture('previewResponse'))->appNotifications()->previewAppNotificationTemplate(
            'meridian',
            new TemplatePreviewRequest('appointment_reminder', 1, ['title' => 'Checkup', 'when' => '09:00']),
        );
        self::assertSame('Reminder: Checkup', $preview->subject);

        $previewByKey = $this->client(200, self::fixture('previewResponse'))->appNotifications()->previewAppNotificationTemplateByKey(
            'meridian',
            'appointment_reminder',
            new TemplatePreviewRequest(null, 1, ['title' => 'Checkup', 'when' => '09:00']),
        );
        self::assertSame('Your appointment is at 09:00.', $previewByKey->text);

        $provider = $this->client(200, self::fixture('smsProviderView'))->appNotifications()->getAppSmsProvider('meridian');
        self::assertSame('bulksms', $provider->providerSlug);

        $upserted = $this->client(200, self::fixture('smsProviderView'))->appNotifications()->upsertAppSmsProvider(
            'meridian',
            new UpsertSmsProviderRequest('bulksms', '01950000-0000-7000-8000-000000000601', null, 'Meridian', 60, 1000, true),
        );
        self::assertTrue($upserted->enabled);

        $sent = $this->client(202, self::fixture('sendResult'))->appNotifications()->sendAppNotification(
            'meridian',
            new SendNotificationRequest('appointment_reminder', 'appt-123-24h', null, 'patient@example.com', null, ['title' => 'Checkup', 'when' => '09:00'], '2026-12-20T09:00:00Z'),
        );
        self::assertSame('scheduled', $sent->state);

        $cancelled = $this->client(200, self::fixture('cancelResult'))->appNotifications()->cancelAppNotification(
            'meridian',
            new CancelNotificationRequest('appt-123-24h'),
        );
        self::assertSame('cancelled', $cancelled->state);

        $status = $this->client(200, self::fixture('deliveryStatus'))->appNotifications()->getAppNotificationStatus('meridian', 'appt-123-24h');
        self::assertSame(0, $status->attemptCount);

        $root = self::BASE . '/v1/notifications/environments/meridian';
        self::assertSame([
            "POST {$root}/templates",
            "GET {$root}/templates",
            "GET {$root}/templates/appointment_reminder?version=1",
            "GET {$root}/templates/appointment_reminder/versions/1",
            "POST {$root}/preview",
            "POST {$root}/templates/appointment_reminder/preview",
            "GET {$root}/sms-provider",
            "PUT {$root}/sms-provider",
            "POST {$root}/send",
            "POST {$root}/cancel",
            "GET {$root}/deliveries/appt-123-24h",
        ], array_column($this->calls, 'route'));
    }

    private function client(int $status, string $body): CustdClient
    {
        $transport = function (string $method, string $url, mixed $sent) use ($status, $body): array {
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent];

            return ['status' => $status, 'headers' => ['content-type' => 'application/json'], 'body' => $body];
        };

        return new CustdClient(self::BASE, 'app-server-token', ['admin_http_client' => $transport]);
    }

    private static function fixture(string $key): string
    {
        $decoded = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/app-notifications.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($decoded);
        self::assertArrayHasKey($key, $decoded);

        return json_encode($decoded[$key], JSON_THROW_ON_ERROR);
    }
}
