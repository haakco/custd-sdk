<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SiteClient creates, lists, changes and deletes the tenant's Sites and rotates their write keys.
 */
final class SiteClient
{
    use ApiClient;
    use SiteClientOperations;
}
