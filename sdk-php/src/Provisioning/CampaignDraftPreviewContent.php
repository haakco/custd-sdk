<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

use HaakCo\Custd\Fields;

/** Rendered content returned for a campaign email draft preview. */
final readonly class CampaignDraftPreviewContent
{
    public function __construct(
        public string $subject,
        public string $html,
        public string $text,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'subject'),
            Fields::string($payload, 'html'),
            Fields::string($payload, 'text'),
        );
    }
}
