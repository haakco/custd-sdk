<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to send a forwarding verification email for a mailbox source. */
final readonly class SendSourceTestRequest
{
    public function __construct(
        public string $forwardEmail,
    ) {
    }

    /** @return array{forwardEmail: string} */
    public function serialise(): array
    {
        return ['forwardEmail' => $this->forwardEmail];
    }
}
