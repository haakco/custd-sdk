<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to append a private staff-only internal note to a ticket. */
final readonly class AddStaffNoteRequest
{
    /** @param list<string> $attachmentUuids */
    public function __construct(
        public string $text,
        public array $attachmentUuids = [],
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['text' => $this->text];
        if ($this->attachmentUuids !== []) {
            $out['attachmentUuids'] = $this->attachmentUuids;
        }

        return $out;
    }
}
