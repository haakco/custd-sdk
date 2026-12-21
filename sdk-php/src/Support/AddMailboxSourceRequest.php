<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to attach an intake source to a mailbox. */
final readonly class AddMailboxSourceRequest
{
    public function __construct(
        public ?string $sourceSlug = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        $out = [];
        if ($this->sourceSlug !== null && $this->sourceSlug !== '') {
            $out['sourceSlug'] = $this->sourceSlug;
        }

        return $out;
    }
}
