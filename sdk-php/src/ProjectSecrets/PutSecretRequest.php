<?php

declare(strict_types=1);

namespace HaakCo\Custd\ProjectSecrets;

/** Request payload to create or rotate a write-only project secret. */
final readonly class PutSecretRequest
{
    public function __construct(
        public string $purpose,
        public string $value,
        public ?string $companyId = null,
        public ?string $createdBySubject = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'purpose' => $this->purpose,
            'value' => $this->value,
        ];
        if ($this->companyId !== null) {
            $payload['companyId'] = $this->companyId;
        }
        if ($this->createdBySubject !== null) {
            $payload['createdBySubject'] = $this->createdBySubject;
        }

        return $payload;
    }
}
