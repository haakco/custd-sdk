<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppServerCredential is a credential the app's own server uses to reach the Custd services selected for it. The
 * secret is in this response only.
 */
final readonly class AppServerCredential
{
    /**
     * @param list<string> $scopes
     * @param list<string> $services
     */
    public function __construct(
        public ?string $app,
        public string $clientId,
        public string $clientSecret,
        public string $scope,
        public ?string $environmentId = null,
        public array $scopes = [],
        public array $services = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalString($payload, 'app'),
            Fields::string($payload, 'clientId'),
            Fields::string($payload, 'clientSecret'),
            Fields::string($payload, 'scope'),
            Fields::optionalString($payload, 'environmentId'),
            Fields::optionalStrings($payload, 'scopes') ?? [],
            Fields::optionalStrings($payload, 'services') ?? [],
        );
    }
}
