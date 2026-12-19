<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to patch mutable settings on an existing mailbox. */
final readonly class UpdateMailboxRequest
{
    public function __construct(
        public ?string $name = null,
        public ?string $senderName = null,
        public bool $clearReplyDomain = false,
        public ?string $replyDomain = null,
        public ?string $staffNoticeMode = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = [];
        if ($this->name !== null) {
            $out['name'] = $this->name;
        }
        if ($this->senderName !== null) {
            $out['senderName'] = $this->senderName;
        }
        if ($this->clearReplyDomain) {
            $out['clearReplyDomain'] = true;
        }
        if ($this->replyDomain !== null) {
            $out['replyDomain'] = $this->replyDomain;
        }
        if ($this->staffNoticeMode !== null) {
            $out['staffNoticeMode'] = $this->staffNoticeMode;
        }

        return $out;
    }
}
