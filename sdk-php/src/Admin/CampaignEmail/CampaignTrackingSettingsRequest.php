<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class CampaignTrackingSettingsRequest
{
    public function __construct(
        public bool $trackingEnabled,
        public bool $openTrackingEnabled,
        public bool $clickTrackingEnabled,
        public string $brandedBaseUrl,
        public bool $archiveEnabled,
        public int $archiveRetentionDays,
    ) {
    }

    /** @return array{trackingEnabled: bool, openTrackingEnabled: bool, clickTrackingEnabled: bool, brandedBaseUrl: string, archiveEnabled: bool, archiveRetentionDays: int} */
    public function serialise(): array
    {
        return [
            'trackingEnabled' => $this->trackingEnabled,
            'openTrackingEnabled' => $this->openTrackingEnabled,
            'clickTrackingEnabled' => $this->clickTrackingEnabled,
            'brandedBaseUrl' => $this->brandedBaseUrl,
            'archiveEnabled' => $this->archiveEnabled,
            'archiveRetentionDays' => $this->archiveRetentionDays,
        ];
    }
}
