<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** The OIDC address claim. Its keys are snake_case, unlike the profile API's address. */
final readonly class ApplicationIdentityAddressClaim
{
    public function __construct(
        public ?string $streetAddress = null,
        public ?string $locality = null,
        public ?string $region = null,
        public ?string $postalCode = null,
        public ?string $country = null,
        public ?string $formatted = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalString($payload, 'street_address'),
            Fields::optionalString($payload, 'locality'),
            Fields::optionalString($payload, 'region'),
            Fields::optionalString($payload, 'postal_code'),
            Fields::optionalString($payload, 'country'),
            Fields::optionalString($payload, 'formatted'),
        );
    }
}
