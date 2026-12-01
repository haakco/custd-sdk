<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** The owner's contact cards, up to 500. Each card becomes one person who owns its phones and emails across every source. */
final readonly class AppMessageAddressBookRequest
{
    /** @param list<AppMessageAddressBookCard> $cards */
    public function __construct(
        public array $cards,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'cards' => array_map(static fn (AppMessageAddressBookCard $card): array => $card->serialise(), $this->cards),
        ];
    }
}
