<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** Request to restore one organisation's database from PITR. confirm must be true. */
final readonly class OrgDatabaseRestoreRequest
{
    public function __construct(
        public bool $confirm,
        public ?string $recoveryTargetTime = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['confirm' => $this->confirm];
        if ($this->recoveryTargetTime !== null && trim($this->recoveryTargetTime) !== '') {
            $payload['recoveryTargetTime'] = trim($this->recoveryTargetTime);
        }

        return $payload;
    }
}
