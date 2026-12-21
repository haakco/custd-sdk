<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One named queue inside a support desk. */
final readonly class Mailbox
{
    /** @param list<MailboxSource> $sources */
    public function __construct(
        public string $mailboxUuid,
        public string $deskUuid,
        public string $name,
        public string $senderName,
        public string $staffNoticeMode,
        public bool $isDefault,
        public string $createdAt,
        public string $updatedAt,
        public ?string $replyDomain = null,
        public array $sources = [],
        public int $heldCount = 0,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $rawSources = Fields::optionalObjects($payload, 'sources') ?? [];

        return new self(
            Fields::string($payload, 'mailboxUuid'),
            Fields::string($payload, 'deskUuid'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'senderName'),
            Fields::string($payload, 'staffNoticeMode'),
            Fields::boolean($payload, 'isDefault'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'replyDomain'),
            array_map(MailboxSource::fromPayload(...), $rawSources),
            Fields::optionalInteger($payload, 'heldCount') ?? 0,
        );
    }
}
