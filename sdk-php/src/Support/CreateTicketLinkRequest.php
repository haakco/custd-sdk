<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to link a Custd resource (for example an error issue) to a ticket. */
final readonly class CreateTicketLinkRequest
{
    public function __construct(
        public string $kind,
        public string $targetUuid,
    ) {
    }

    /** @return array{kind: string, targetUuid: string} */
    public function serialise(): array
    {
        return [
            'kind' => $this->kind,
            'targetUuid' => $this->targetUuid,
        ];
    }
}
