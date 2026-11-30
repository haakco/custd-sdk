<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** An empty value clears an optional field. A given address replaces the stored one. */
final readonly class ProfileValuesRequest
{
    /**
     * @param list<ProfileValue> $values
     */
    public function __construct(
        public array $values = [],
        public ?ApplicationProfileAddress $address = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [];
        if ($this->values !== [] || $this->address === null) {
            $body['values'] = array_map(static fn (ProfileValue $item): array => $item->serialise(), $this->values);
        }
        if ($this->address !== null) {
            $body['address'] = $this->address->serialise();
        }

        return $body;
    }
}
