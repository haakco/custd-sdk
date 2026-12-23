<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * EmailRelayClient keeps a tenant's outbound email relay and sends its test message.
 */
final class EmailRelayClient
{
    use ApiClient;
    use EmailRelayClientOperations;
}
