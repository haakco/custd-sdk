<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * A postal address on the profile API. `country` is ISO 3166-1 alpha-2. `formatted` is derived by Custd
 * on read and never sent; writing an address whose parts are all empty clears the stored address.
 */
final readonly class ApplicationProfileAddress
{
    public function __construct(
        public string $streetAddress = '',
        public string $locality = '',
        public string $region = '',
        public string $postalCode = '',
        public string $country = '',
        public string $formatted = '',
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalString($payload, 'streetAddress') ?? '',
            Fields::optionalString($payload, 'locality') ?? '',
            Fields::optionalString($payload, 'region') ?? '',
            Fields::optionalString($payload, 'postalCode') ?? '',
            Fields::optionalString($payload, 'country') ?? '',
            Fields::optionalString($payload, 'formatted') ?? '',
        );
    }

    /** An all-empty address serialises as `{}`, which clears it. */
    public function serialise(): \stdClass
    {
        return (object) array_filter([
            'streetAddress' => $this->streetAddress,
            'locality' => $this->locality,
            'region' => $this->region,
            'postalCode' => $this->postalCode,
            'country' => $this->country,
        ], static fn (string $part): bool => $part !== '');
    }
}
