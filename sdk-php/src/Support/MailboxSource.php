<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Intake channel attached to a mailbox. */
final readonly class MailboxSource
{
    public function __construct(
        public string $sourceUuid,
        public string $mailboxUuid,
        public string $sourceSlug,
        public string $state,
        public string $createdAt,
        public ?string $updatedAt = null,
        public ?string $intakeAddress = null,
        public ?string $lastItemReceivedAt = null,
        public ?string $lastError = null,
        public bool $testVerified = false,
        public int $heldCount = 0,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'sourceUuid'),
            Fields::string($payload, 'mailboxUuid'),
            Fields::string($payload, 'sourceSlug'),
            Fields::string($payload, 'state'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'updatedAt'),
            Fields::optionalString($payload, 'intakeAddress'),
            Fields::optionalString($payload, 'lastItemReceivedAt'),
            Fields::optionalString($payload, 'lastError'),
            Fields::optionalBoolean($payload, 'testVerified') ?? false,
            Fields::optionalInteger($payload, 'heldCount') ?? 0,
        );
    }
}
