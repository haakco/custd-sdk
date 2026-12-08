<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Admin\EmailRelay\CampaignTestSelection;

/** One published email for a list or a saved segment. Set one of $audienceListId and $audienceSegmentId. */
final readonly class CampaignNewsletterRequest
{
    /**
     * @param string $id Your UUID for the newsletter. Sending the same request again does nothing.
     * @param string $scheduledAt Up to seven days ahead. A past time sends now.
     */
    public function __construct(
        public string $id,
        public string $scheduledAt,
        public CampaignTestSelection $campaign,
        public ?string $audienceListId = null,
        public ?string $audienceSegmentId = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return array_filter([
            'id' => $this->id,
            'scheduledAt' => $this->scheduledAt,
            'campaign' => $this->campaign->serialise(),
            'audienceListId' => $this->audienceListId,
            'audienceSegmentId' => $this->audienceSegmentId,
        ], static fn (mixed $value): bool => $value !== null);
    }
}
