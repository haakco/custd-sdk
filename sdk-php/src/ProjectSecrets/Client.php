<?php

declare(strict_types=1);

namespace HaakCo\Custd\ProjectSecrets;

use HaakCo\Custd\Admin\ApiClient;

/**
 * Client for Custd Project Secrets API (/api/v1/project-secrets): write-only project environment
 * secrets and consumer bindings. Responses never include secret plaintext.
 */
final class Client
{
    use ApiClient;
    use ClientOperations;
}
