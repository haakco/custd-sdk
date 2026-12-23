<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * UncertaintyModelClient keeps uncertainty models and their immutable versions, and runs them on the Analytics
 * API.
 */
final class UncertaintyModelClient
{
    use ApiClient;
    use UncertaintyModelClientOperations;
}
