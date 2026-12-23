<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * NotificationClient keeps the tenant's notification webhooks and destinations and replays deliveries.
 */
final class NotificationClient
{
    use ApiClient;
    use NotificationClientOperations;
}
