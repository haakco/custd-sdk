<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** What the ticket's channel (`email` or `product`) allows in a public reply. */
final readonly class ReplyRules
{
    public function __construct(
        public string $channelSlug,
        public int $maxTextChars,
        public int $maxFiles,
        public int $maxFileBytes,
        public bool $stayAfterSend,
        public int $maxTotalFileBytes = 0,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'channelSlug'),
            Fields::integer($payload, 'maxTextChars'),
            Fields::integer($payload, 'maxFiles'),
            Fields::integer($payload, 'maxFileBytes'),
            Fields::boolean($payload, 'stayAfterSend'),
            Fields::optionalInteger($payload, 'maxTotalFileBytes') ?? 0,
        );
    }
}
