<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to create a mailbox inside a desk. */
final readonly class CreateMailboxRequest
{
    public function __construct(
        public string $name,
        public ?string $senderName = null,
        public ?string $replyDomain = null,
        public ?string $staffNoticeMode = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['name' => $this->name];
        if ($this->senderName !== null && $this->senderName !== '') {
            $out['senderName'] = $this->senderName;
        }
        if ($this->replyDomain !== null && $this->replyDomain !== '') {
            $out['replyDomain'] = $this->replyDomain;
        }
        if ($this->staffNoticeMode !== null && $this->staffNoticeMode !== '') {
            $out['staffNoticeMode'] = $this->staffNoticeMode;
        }

        return $out;
    }
}
