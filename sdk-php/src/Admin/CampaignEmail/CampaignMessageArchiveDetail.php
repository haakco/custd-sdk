<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignMessageArchiveDetail
{
    public function __construct(
        public string $deliveryUuid,
        public string $messageUuid,
        public string $templateId,
        public string $recipientEmail,
        public string $fromAddress,
        public string $subject,
        public int $compressedBytes,
        public string $sentAt,
        public string $expiresAt,
        public string $html,
        public string $text,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'deliveryUuid'),
            Fields::string($payload, 'messageUuid'),
            Fields::string($payload, 'templateId'),
            Fields::string($payload, 'recipientEmail'),
            Fields::string($payload, 'fromAddress'),
            Fields::string($payload, 'subject'),
            Fields::integer($payload, 'compressedBytes'),
            Fields::string($payload, 'sentAt'),
            Fields::string($payload, 'expiresAt'),
            Fields::string($payload, 'html'),
            Fields::string($payload, 'text'),
        );
    }
}
