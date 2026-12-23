<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Daily limits of one environment on a desk. */
final readonly class FairUseCaps
{
    public function __construct(
        public int $maxTicketsPerDay,
        public int $maxMessagesPerDay,
        public int $maxEmailsPerDay,
        public int $maxAttachmentBytesPerDay,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'maxTicketsPerDay'),
            Fields::integer($payload, 'maxMessagesPerDay'),
            Fields::integer($payload, 'maxEmailsPerDay'),
            Fields::integer($payload, 'maxAttachmentBytesPerDay'),
        );
    }
}
