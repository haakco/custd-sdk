<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to append a customer message to a ticket. */
final readonly class AddMessageRequest
{
    /** @param list<string> $attachmentUuids */
    public function __construct(
        public string $accountId,
        public ActorUser $user,
        public string $text,
        public array $attachmentUuids = [],
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = [
            'accountId' => $this->accountId,
            'user' => $this->user->serialise(),
            'text' => $this->text,
        ];
        if ($this->attachmentUuids !== []) {
            $out['attachmentUuids'] = $this->attachmentUuids;
        }

        return $out;
    }
}
