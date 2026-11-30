<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** A name seen for one correspondent address. nameKind is address_book, saved_contact, business or push. */
final readonly class AppMessageContact
{
    public function __construct(
        public string $address,
        public string $nameKind,
        public string $name,
        public string $observedAt,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return [
            'address' => $this->address,
            'nameKind' => $this->nameKind,
            'name' => $this->name,
            'observedAt' => $this->observedAt,
        ];
    }
}
