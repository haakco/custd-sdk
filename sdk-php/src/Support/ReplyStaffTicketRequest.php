<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to send a public staff reply on a ticket. */
final readonly class ReplyStaffTicketRequest
{
    /** @param list<string> $attachmentUuids */
    public function __construct(
        public string $text,
        public array $attachmentUuids = [],
        public bool $assistantDrafted = false,
        public ?int $expectedLastSequence = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['text' => $this->text];
        if ($this->attachmentUuids !== []) {
            $out['attachmentUuids'] = $this->attachmentUuids;
        }
        if ($this->assistantDrafted) {
            $out['assistantDrafted'] = true;
        }
        if ($this->expectedLastSequence !== null) {
            $out['expectedLastSequence'] = $this->expectedLastSequence;
        }

        return $out;
    }
}
