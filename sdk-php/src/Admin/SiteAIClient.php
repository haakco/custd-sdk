<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/** Site Insights AI policy, consent and metered usage. */
final class SiteAIClient
{
    use SiteAIClientOperations;

    public function __construct(private readonly ApiHttp $http)
    {
    }
}
