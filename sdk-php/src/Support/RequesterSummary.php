<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Requester search result carrying the requester record and ticket count. */
final readonly class RequesterSummary
{
    public function __construct(
        public Requester $requester,
        public int $ticketCount,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Requester::fromPayload(Fields::object($payload, 'requester')),
            Fields::integer($payload, 'ticketCount'),
        );
    }
}
