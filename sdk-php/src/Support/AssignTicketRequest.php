<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to assign a ticket to a staff user or clear assignment when null. */
final readonly class AssignTicketRequest
{
    public function __construct(
        public ?string $assigneeUserUuid,
        public ?string $assigneeName = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['assigneeUserUuid' => $this->assigneeUserUuid];
        if ($this->assigneeName !== null && $this->assigneeName !== '') {
            $out['assigneeName'] = $this->assigneeName;
        }

        return $out;
    }
}
