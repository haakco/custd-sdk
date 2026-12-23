<?php

declare(strict_types=1);

namespace HaakCo\Custd\Ingest;

/** The approval of a new cleanup job. It ends at a time in the future; Custd takes the identity from the credential. */
final readonly class CleanupApproval
{
    public function __construct(
        public string $expiresAt,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['expiresAt' => $this->expiresAt];
    }
}
