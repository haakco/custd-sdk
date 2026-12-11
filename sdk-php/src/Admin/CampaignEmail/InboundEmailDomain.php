<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class InboundEmailDomain
{
    public function __construct(
        public string $uuid,
        public string $domain,
        public string $verificationHost,
        public string $verificationToken,
        public ?string $verifiedAt,
        public bool $emitContactEvent,
        public bool $deliverWebhook,
        public int $retentionDays,
        public ?string $revokedAt,
        public string $createdAt,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'domain'),
            Fields::string($payload, 'verificationHost'),
            Fields::string($payload, 'verificationToken'),
            Fields::optionalString($payload, 'verifiedAt'),
            Fields::boolean($payload, 'emitContactEvent'),
            Fields::boolean($payload, 'deliverWebhook'),
            Fields::integer($payload, 'retentionDays'),
            Fields::optionalString($payload, 'revokedAt'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}
