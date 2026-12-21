<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\Notification\NotificationWebhookCreateRequest;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

final class NotificationClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    /** @var list<array{route: string, body: array<string, mixed>|null}> */
    private array $calls = [];

    public function testWebhookListCreateAndDeleteForwardCompanySlug(): void
    {
        $this->client(200, '{"subscriptions":[]}')
            ->adminNotifications()
            ->listWebhooks('hc-space-1');

        $this->client(201, '{"createdAt":"2026-11-20T06:00:00Z","enabled":true,"endpoint":"https://example.com/hook","kind":"webhook","name":"alerts","signingSecret":"sec","updatedAt":"2026-11-20T06:00:00Z","uuid":"wh-1"}')
            ->adminNotifications()
            ->createWebhook(new NotificationWebhookCreateRequest('', true, 'https://example.com/hook', 'alerts'), 'hc-space-1');

        $this->client(201, '{"createdAt":"2026-11-20T06:00:00Z","enabled":true,"endpoint":"https://example.com/hook","kind":"webhook","name":"alerts","signingSecret":"sec","updatedAt":"2026-11-20T06:00:00Z","uuid":"wh-2"}')
            ->adminNotifications()
            ->createWebhook(new NotificationWebhookCreateRequest('hc-explicit', true, 'https://example.com/hook', 'alerts'), 'hc-space-1');

        $this->client(204, '')
            ->adminNotifications()
            ->deleteWebhook('wh-1', 'hc-space-1');

        self::assertSame([
            'GET http://localhost:8080/api/v1/admin/notification-webhooks?companySlug=hc-space-1',
            'POST http://localhost:8080/api/v1/admin/notification-webhooks?companySlug=hc-space-1',
            'POST http://localhost:8080/api/v1/admin/notification-webhooks?companySlug=hc-space-1',
            'DELETE http://localhost:8080/api/v1/admin/notification-webhooks/wh-1?companySlug=hc-space-1',
        ], array_column($this->calls, 'route'));

        self::assertIsArray($this->calls[1]['body']);
        self::assertIsArray($this->calls[2]['body']);
        self::assertSame('hc-space-1', $this->calls[1]['body']['companySlug']);
        self::assertSame('hc-explicit', $this->calls[2]['body']['companySlug']);
    }

    private function client(int $status, string $body): CustdClient
    {
        $transport = function (string $method, string $url, ?array $sent) use ($status, $body): array {
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent];

            return ['status' => $status, 'headers' => ['content-type' => 'application/json'], 'body' => $body];
        };

        return new CustdClient(self::BASE, 'broker-token', ['admin_http_client' => $transport]);
    }
}
