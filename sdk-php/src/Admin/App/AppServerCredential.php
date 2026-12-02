<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppServerCredential is a credential the app's own server uses to record its audit events and usage. The secret
 * is in this response only.
 */
final readonly class AppServerCredential
{
    public function __construct(
        public string $app,
        public string $clientId,
        public string $clientSecret,
        public string $scope,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'app'),
            Fields::string($payload, 'clientId'),
            Fields::string($payload, 'clientSecret'),
            Fields::string($payload, 'scope'),
        );
    }
}
