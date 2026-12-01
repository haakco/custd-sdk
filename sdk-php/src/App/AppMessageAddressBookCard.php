<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** One contact card. Phones are international format: + and digits, for example +27821234567. */
final readonly class AppMessageAddressBookCard
{
    /**
     * @param list<string> $phones
     * @param list<string> $emails
     */
    public function __construct(
        public string $displayName,
        public array $phones = [],
        public array $emails = [],
    ) {
    }

    /** @return array<string, string|list<string>> */
    public function serialise(): array
    {
        return [
            'displayName' => $this->displayName,
            'phones' => $this->phones,
            'emails' => $this->emails,
        ];
    }
}
