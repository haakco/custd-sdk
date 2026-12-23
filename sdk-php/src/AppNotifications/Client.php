<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

use HaakCo\Custd\Admin\ApiClient;

/**
 * Client for Custd App Notifications API (/v1/app-notifications/{slug}/...).
 * Paths are mounted directly at the server root, not under /api/v1.
 */
final class Client
{
    use ApiClient;
    use ClientOperations;
}
