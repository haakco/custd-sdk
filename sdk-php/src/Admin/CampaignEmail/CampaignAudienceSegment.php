<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignAudienceSegment
{
    /** @param list<CampaignContactValue> $predicates */
    public function __construct(
        public string $uuid,
        public string $name,
        public string $audienceListId,
        public array $predicates,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $draft = CampaignAudienceSegmentDraft::fromPayload($payload);

        return new self(Fields::string($payload, 'uuid'), $draft->name, $draft->audienceListId, $draft->predicates);
    }
}
