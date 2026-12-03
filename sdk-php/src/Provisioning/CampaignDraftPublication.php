<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

use HaakCo\Custd\Fields;

/** Immutable publication envelope returned with a campaign email draft preview. */
final readonly class CampaignDraftPublication
{
    public function __construct(
        public string $revision,
        public string $artifactJson,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'revision'),
            Fields::string($payload, 'artifactJson'),
        );
    }
}
