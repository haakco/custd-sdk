<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\AppNotifications\Client as AppNotificationsClient;
use HaakCo\Custd\AppNotifications\InboxResponse;
use HaakCo\Custd\AppNotifications\MarkAllReadRequest;
use HaakCo\Custd\AppNotifications\MarkAllReadResult;
use HaakCo\Custd\AppNotifications\MarkReadResult;
use HaakCo\Custd\AppNotifications\NotificationPreferences;
use HaakCo\Custd\AppNotifications\NotifyRequest;
use HaakCo\Custd\AppNotifications\NotifyResult;
use HaakCo\Custd\AppNotifications\UpdatePreferencesRequest;

final readonly class AppInboxClient
{
    public function __construct(
        private AppNotificationsClient $notifications,
        private string $environmentId = '',
    ) {
    }

    public function notify(NotifyRequest $request): NotifyResult
    {
        return $this->notifications->notifyRecipient($this->requireEnv('inbox.notify'), $request);
    }

    public function list(
        string $recipientSubject,
        ?string $organisationId = null,
        ?bool $unreadOnly = null,
        ?int $limit = null,
    ): InboxResponse {
        return $this->notifications->listRecipientInbox(
            $this->requireEnv('inbox.list'),
            $recipientSubject,
            $organisationId,
            $unreadOnly,
            $limit,
        );
    }

    public function markRead(string $recipientSubject, string $notificationId): MarkReadResult
    {
        return $this->notifications->markInboxNotificationRead(
            $this->requireEnv('inbox.markRead'),
            $recipientSubject,
            $notificationId,
        );
    }

    public function markAllRead(
        string $recipientSubject,
        MarkAllReadRequest $request = new MarkAllReadRequest(),
        ?string $organisationId = null,
    ): MarkAllReadResult {
        return $this->notifications->markAllInboxNotificationsRead(
            $this->requireEnv('inbox.markAllRead'),
            $recipientSubject,
            $request,
            $organisationId,
        );
    }

    public function getPreferences(string $recipientSubject): NotificationPreferences
    {
        return $this->notifications->getNotificationPreferences(
            $this->requireEnv('inbox.getPreferences'),
            $recipientSubject,
        );
    }

    public function updatePreferences(
        string $recipientSubject,
        UpdatePreferencesRequest $request,
    ): NotificationPreferences {
        return $this->notifications->updateNotificationPreferences(
            $this->requireEnv('inbox.updatePreferences'),
            $recipientSubject,
            $request,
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
