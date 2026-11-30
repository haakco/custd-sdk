<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class CurrentApplicationProfile
{
    /**
     * @param list<Field> $fields
     */
    public function __construct(
        public array $fields,
        public ?bool $managedPhoto = null,
        public ?ApplicationProfileAddress $address = null,
        /** False until Custd can verify a phone number; a stored number is the person's own claim. */
        public bool $phoneNumberVerified = false,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(Field::fromPayload(...), Fields::objects($payload, 'fields')),
            Fields::optionalBoolean($payload, 'managedPhoto'),
            self::address($payload, 'address'),
            Fields::optionalBoolean($payload, 'phoneNumberVerified') ?? false,
        );
    }

    private static function address(\stdClass $payload, string $key): ?ApplicationProfileAddress
    {
        $address = Fields::optionalObject($payload, $key);

        return $address === null ? null : ApplicationProfileAddress::fromPayload($address);
    }
}
