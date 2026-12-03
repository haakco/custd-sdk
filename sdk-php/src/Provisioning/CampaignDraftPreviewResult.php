<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

use HaakCo\Custd\Fields;

/** Rendered preview and immutable publication envelope for a campaign email draft. */
final readonly class CampaignDraftPreviewResult
{
    public function __construct(
        public CampaignDraftPreviewContent $preview,
        public CampaignDraftPublication $publication,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            CampaignDraftPreviewContent::fromPayload(Fields::object($payload, 'preview')),
            CampaignDraftPublication::fromPayload(Fields::object($payload, 'publication')),
        );
    }
}
