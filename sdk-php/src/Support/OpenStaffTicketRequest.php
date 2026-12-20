<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to open a customer ticket on behalf of staff or an internal ticket. */
final readonly class OpenStaffTicketRequest
{
    /**
     * @param list<TicketLink> $links
     * @param list<string> $attachmentUuids
     */
    public function __construct(
        public string $subject,
        public string $text,
        public bool $isInternal = false,
        public ?string $environmentUuid = null,
        public ?string $mailboxUuid = null,
        public ?AccountRef $account = null,
        public ?ActorUser $user = null,
        public array $links = [],
        public array $attachmentUuids = [],
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = [
            'subject' => $this->subject,
            'text' => $this->text,
        ];
        if ($this->isInternal) {
            $out['isInternal'] = true;
        }
        if ($this->environmentUuid !== null && $this->environmentUuid !== '') {
            $out['environmentUuid'] = $this->environmentUuid;
        }
        if ($this->mailboxUuid !== null && $this->mailboxUuid !== '') {
            $out['mailboxUuid'] = $this->mailboxUuid;
        }
        if ($this->account !== null) {
            $out['account'] = $this->account->serialise();
        }
        if ($this->user !== null) {
            $out['user'] = $this->user->serialise();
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
