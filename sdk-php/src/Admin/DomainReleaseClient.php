<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * DomainReleaseClient lets HaakCo staff release a name one company holds, so another company can prove and hold
 * it. It needs `platform.domains.release`.
 */
final class DomainReleaseClient
{
    use ApiClient;
    use DomainReleaseClientOperations;
}
