<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

/** Provide exactly one of $messageUuid or $email. */
final readonly class InboundEmailEraseRequest
{
    public function __construct(
        public ?string $messageUuid = null,
        public ?string $email = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return array_filter([
            'messageUuid' => $this->messageUuid,
            'email' => $this->email,
        ], static fn (?string $value): bool => $value !== null);
    }
}
