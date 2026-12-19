<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to open a support ticket from a client's server. */
final readonly class OpenTicketRequest
{
    /**
     * @param list<TicketLink> $links
     * @param list<string> $attachmentUuids
     */
    public function __construct(
        public AccountRef $account,
        public ActorUser $user,
        public string $subject,
        public string $text,
        public ?string $mailboxUuid = null,
        public array $links = [],
        public array $attachmentUuids = [],
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = [
            'account' => $this->account->serialise(),
            'user' => $this->user->serialise(),
            'subject' => $this->subject,
            'text' => $this->text,
        ];
        if ($this->mailboxUuid !== null && $this->mailboxUuid !== '') {
            $out['mailboxUuid'] = $this->mailboxUuid;
        }
        if ($this->links !== []) {
            $out['links'] = array_map(static fn (TicketLink $l): array => $l->serialise(), $this->links);
        }
        if ($this->attachmentUuids !== []) {
            $out['attachmentUuids'] = $this->attachmentUuids;
        }

        return $out;
    }
}
