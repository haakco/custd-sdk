<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to add and remove tags by name. A new name is created. */
final readonly class ChangeTicketTagsRequest
{
    /**
     * @param list<string> $add
     * @param list<string> $remove
     */
    public function __construct(
        public array $add = [],
        public array $remove = [],
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['add' => $this->add, 'remove' => $this->remove];
    }
}
