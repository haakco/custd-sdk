<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class CRMSyncRequest
{
    public function __construct(
        public string $email,
        public ?string $idempotencyKey = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return array_filter([
            'email' => $this->email,
            'idempotencyKey' => $this->idempotencyKey,
        ], static fn (?string $value): bool => $value !== null);
    }
}
