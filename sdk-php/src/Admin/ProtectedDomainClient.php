<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * ProtectedDomainClient is the platform operator's control of protected names and the companies allowed to
 * use one. It needs `platform.protected_domains.manage`.
 */
final class ProtectedDomainClient
{
    use ApiClient;
    use ProtectedDomainClientOperations;
}
