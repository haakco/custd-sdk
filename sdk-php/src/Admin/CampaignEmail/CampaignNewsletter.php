<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

/** One newsletter and how its emails are doing. $excluded contacts may not be emailed. */
final readonly class CampaignNewsletter
{
    public function __construct(
        public string $id,
        public string $scheduledAt,
        public string $revision,
        public int $recipients,
        public int $excluded,
        public ?string $cancelledAt,
        public int $pending,
        public int $processing,
        public int $sent,
        public int $failed,
        public int $cancelled,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'scheduledAt'),
            Fields::string($payload, 'revision'),
            Fields::integer($payload, 'recipients'),
            Fields::integer($payload, 'excluded'),
            Fields::optionalString($payload, 'cancelledAt'),
            Fields::integer($payload, 'pending'),
            Fields::integer($payload, 'processing'),
            Fields::integer($payload, 'sent'),
            Fields::integer($payload, 'failed'),
            Fields::integer($payload, 'cancelled'),
        );
    }
}
