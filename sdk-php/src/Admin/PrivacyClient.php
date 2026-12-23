<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * PrivacyClient keeps the tenant's consent records, identifier mappings and privacy rules.
 */
final class PrivacyClient
{
    use ApiClient;
    use PrivacyClientOperations;
}
