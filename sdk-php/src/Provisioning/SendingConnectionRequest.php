<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

/** The sender and send-only key for one stream. Custd stores the token encrypted and never returns it. */
final readonly class SendingConnectionRequest
{
    public function __construct(
        public string $from,
        #[\SensitiveParameter] public string $token,
    ) {
    }

    /** @return array{from: string, token: string} */
    public function serialise(): array
    {
        return ['from' => $this->from, 'token' => $this->token];
    }
}
