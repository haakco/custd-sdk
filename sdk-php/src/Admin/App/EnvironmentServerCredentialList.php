<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/** Active server credentials bound to a project environment. */
final readonly class EnvironmentServerCredentialList
{
    /** @param list<EnvironmentServerCredentialSummary> $credentials */
    public function __construct(
        public array $credentials,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(
                EnvironmentServerCredentialSummary::fromPayload(...),
                Fields::objects($payload, 'credentials'),
            ),
        );
    }
}
