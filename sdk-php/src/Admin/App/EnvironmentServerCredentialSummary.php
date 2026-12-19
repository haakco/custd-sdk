<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/** Metadata for one active environment server credential without its secret. */
final readonly class EnvironmentServerCredentialSummary
{
    /**
     * @param list<string> $scopes
     * @param list<string> $services
     */
    public function __construct(
        public string $clientId,
        public string $createdAt,
        public ?string $app = null,
        public ?string $environmentId = null,
        public array $scopes = [],
        public array $services = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'clientId'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'app'),
            Fields::optionalString($payload, 'environmentId'),
            Fields::optionalStrings($payload, 'scopes') ?? [],
            Fields::optionalStrings($payload, 'services') ?? [],
        );
    }
}
