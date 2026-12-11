<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

/** Provide $recipientEmail and/or $deliveryUuid to erase matching archived messages. */
final readonly class CampaignMessageArchiveEraseRequest
{
    public function __construct(
        public ?string $recipientEmail = null,
        public ?string $deliveryUuid = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return array_filter([
            'recipientEmail' => $this->recipientEmail,
            'deliveryUuid' => $this->deliveryUuid,
        ], static fn (?string $value): bool => $value !== null);
    }
}
