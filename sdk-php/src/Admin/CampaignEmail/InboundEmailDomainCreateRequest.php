<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class InboundEmailDomainCreateRequest
{
    public function __construct(
        public string $domain,
        public ?bool $emitContactEvent = null,
        public ?bool $deliverWebhook = null,
        public ?int $retentionDays = null,
    ) {
    }

    /** @return array<string, string|bool|int> */
    public function serialise(): array
    {
        return array_filter([
            'domain' => $this->domain,
            'emitContactEvent' => $this->emitContactEvent,
            'deliverWebhook' => $this->deliverWebhook,
            'retentionDays' => $this->retentionDays,
        ], static fn (string|bool|int|null $value): bool => $value !== null);
    }
}
