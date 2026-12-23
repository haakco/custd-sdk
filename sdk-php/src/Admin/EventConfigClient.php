<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * EventConfigClient lists and changes the tenant's event categories and event types.
 */
final class EventConfigClient
{
    use ApiClient;
    use EventConfigClientOperations;
}
