<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

final readonly class PreviewOwnedCampaignEmailRevisionRequest
{
    /** @param array<string, string> $slots */
    public function __construct(
        public string $ownerSubject,
        public array $slots,
    ) {
    }

    /** @return array{ownerSubject: string, slots: \stdClass} */
    public function serialise(): array
    {
        return [
            'ownerSubject' => $this->ownerSubject,
            'slots' => (object) $this->slots,
        ];
    }
}
