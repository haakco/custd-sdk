<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\AppNotifications\Client as AppNotificationsClient;
use HaakCo\Custd\AppNotifications\CreateWebhookRequest;
use HaakCo\Custd\AppNotifications\CreateWebhookResponse;
use HaakCo\Custd\AppNotifications\EmitWebhookRequest;
use HaakCo\Custd\AppNotifications\EmitWebhookResponse;
use HaakCo\Custd\AppNotifications\ListDeliveriesResponse;
use HaakCo\Custd\AppNotifications\ListWebhooksResponse;
use HaakCo\Custd\AppNotifications\UpdateWebhookRequest;
use HaakCo\Custd\AppNotifications\UpdateWebhookResponse;
use HaakCo\Custd\AppNotifications\WebhookDelivery;

final readonly class AppWebhooksClient
{
    public function __construct(
        private AppNotificationsClient $notifications,
        private string $environmentId = '',
    ) {
    }

    public function create(string $organisationId, CreateWebhookRequest $request): CreateWebhookResponse
    {
        return $this->notifications->createCustomerWebhook(
            $this->requireEnv('webhooks.create'),
            $organisationId,
            $request,
        );
    }

    public function list(string $organisationId): ListWebhooksResponse
    {
        return $this->notifications->listCustomerWebhooks($this->requireEnv('webhooks.list'), $organisationId);
    }

    public function update(
        string $organisationId,
        string $webhookId,
        UpdateWebhookRequest $request = new UpdateWebhookRequest(),
    ): UpdateWebhookResponse {
        return $this->notifications->updateCustomerWebhook(
            $this->requireEnv('webhooks.update'),
            $organisationId,
            $webhookId,
            $request,
        );
    }

    public function delete(string $organisationId, string $webhookId): void
    {
        $this->notifications->deleteCustomerWebhook($this->requireEnv('webhooks.delete'), $organisationId, $webhookId);
    }

    public function emit(string $organisationId, EmitWebhookRequest $request): EmitWebhookResponse
    {
        return $this->notifications->emitCustomerWebhookEvent(
            $this->requireEnv('webhooks.emit'),
            $organisationId,
            $request,
        );
    }

    public function listDeliveries(string $organisationId, string $webhookId, ?int $limit = null): ListDeliveriesResponse
    {
        return $this->notifications->listCustomerWebhookDeliveries(
            $this->requireEnv('webhooks.listDeliveries'),
            $organisationId,
            $webhookId,
            $limit,
        );
    }

    public function replayDelivery(string $organisationId, string $deliveryId): WebhookDelivery
    {
        return $this->notifications->replayCustomerWebhookDelivery(
            $this->requireEnv('webhooks.replayDelivery'),
            $organisationId,
            $deliveryId,
        );
    }

    private function requireEnv(string $operation): string
    {
        $envId = trim($this->environmentId);
        if ($envId === '') {
            throw new \InvalidArgumentException("custd: environmentId is required for {$operation}");
        }

        return $envId;
    }
}
