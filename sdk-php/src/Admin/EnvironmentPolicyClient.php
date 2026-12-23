<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * EnvironmentPolicyClient reads and changes which event environments the tenant accepts.
 */
final class EnvironmentPolicyClient
{
    use ApiClient;
    use EnvironmentPolicyClientOperations;
}
