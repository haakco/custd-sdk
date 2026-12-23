<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppServerCredentialList is the metadata of an app's active server credentials.
 */
final readonly class AppServerCredentialList
{
    /**
     * @param list<EnvironmentServerCredentialSummary> $credentials
     */
    public function __construct(
        public array $credentials,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(EnvironmentServerCredentialSummary::fromPayload(...), Fields::objects($payload, 'credentials')),
        );
    }
}
