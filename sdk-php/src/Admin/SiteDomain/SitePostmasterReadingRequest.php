<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** SitePostmasterReadingRequest records one daily Google Postmaster Tools spam-rate reading. */
final readonly class SitePostmasterReadingRequest
{
    /**
     * @param  string  $metricDate  UTC date of the Postmaster metric in YYYY-MM-DD format
     * @param  SitePostmasterStatus::OK|SitePostmasterStatus::NO_DATA  $status
     * @param  string  $polledAt  RFC 3339 timestamp of when Google Postmaster Tools was polled
     * @param  float|null  $spamRate  user-reported spam rate between 0 and 1; required when status is ok
     */
    public function __construct(
        public string $metricDate,
        public string $status,
        public string $polledAt,
        public ?float $spamRate = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        $payload = [
            'metricDate' => $this->metricDate,
            'status' => $this->status,
            'polledAt' => $this->polledAt,
        ];
        if ($this->spamRate !== null) {
            $payload['spamRate'] = $this->spamRate;
        }

        return $payload;
    }
}
