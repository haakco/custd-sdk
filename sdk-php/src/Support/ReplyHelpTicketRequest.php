<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** A reply to one of the company's help tickets. */
final readonly class ReplyHelpTicketRequest
{
    public function __construct(
        public string $text,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'text' => $this->text,
        ];
    }
}
