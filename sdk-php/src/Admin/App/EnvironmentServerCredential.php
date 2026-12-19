<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/** Newly created environment server credential; clientSecret is returned once only. */
final readonly class EnvironmentServerCredential
{
    /**
     * @param list<string> $scopes
     * @param list<string> $services
     */
    public function __construct(
        public string $clientId,
        public string $clientSecret,
        public string $scope,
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
            Fields::string($payload, 'clientSecret'),
            Fields::string($payload, 'scope'),
            Fields::optionalString($payload, 'app'),
            Fields::optionalString($payload, 'environmentId'),
            Fields::optionalStrings($payload, 'scopes') ?? [],
            Fields::optionalStrings($payload, 'services') ?? [],
        );
    }
}
