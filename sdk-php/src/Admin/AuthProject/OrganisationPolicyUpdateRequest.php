<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** Request payload to update an environment organisation's policy settings. */
final readonly class OrganisationPolicyUpdateRequest
{
    public function __construct(
        public ?bool $mfaRequired,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        return [
            'mfaRequired' => $this->mfaRequired,
        ];
    }
}
