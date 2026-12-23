<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * ClientSetupClient runs a client's first setup: the bootstrap checklist and the declarative tenant manifest
 * with its readiness.
 */
final class ClientSetupClient
{
    use ApiClient;
    use ClientSetupClientOperations;
}
