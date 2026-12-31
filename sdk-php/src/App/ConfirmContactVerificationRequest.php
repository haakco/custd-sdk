<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/**
 * One-time verification code submission for a linked email or phone contact point.
 */
final readonly class ConfirmContactVerificationRequest
{
    public function __construct(
        #[\SensitiveParameter]
        public string $code,
    ) {
    }

    /** @return array{code: string} */
    public function serialise(): array
    {
        return [
            'code' => $this->code,
        ];
    }

    /** @return array{code: string} */
    public function __debugInfo(): array
    {
        return ['code' => '<redacted>'];
    }
}
