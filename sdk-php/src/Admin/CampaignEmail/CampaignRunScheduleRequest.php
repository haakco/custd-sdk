<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Admin\EmailRelay\CampaignTestSelection;

final readonly class CampaignRunScheduleRequest
{
    /**
     * $audienceSegmentId selects its own audience list and contacts, so it replaces $recipients, $audienceListId
     * and $audienceDigest.
     *
     * @param list<string> $recipients
     */
    public function __construct(
        public CampaignTestSelection $campaign,
        public string $id,
        public string $scheduledAt,
        public ?string $audienceDigest = null,
        public ?string $audienceListId = null,
        public array $recipients = [],
        public ?string $audienceSegmentId = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'campaign' => $this->campaign->serialise(),
            'id' => $this->id,
            'scheduledAt' => $this->scheduledAt,
        ];
        if ($this->audienceDigest !== null) {
            $body['audienceDigest'] = $this->audienceDigest;
        }
        if ($this->audienceListId !== null) {
            $body['audienceListId'] = $this->audienceListId;
        }
        if ($this->recipients !== []) {
            $body['recipients'] = $this->recipients;
        }
        if ($this->audienceSegmentId !== null) {
            $body['audienceSegmentId'] = $this->audienceSegmentId;
        }

        return $body;
    }
}
