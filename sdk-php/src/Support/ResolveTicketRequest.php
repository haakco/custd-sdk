<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to resolve a ticket as a named customer user. */
final readonly class ResolveTicketRequest
{
    public function __construct(
        public string $accountId,
        public ActorUser $user,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'accountId' => $this->accountId,
            'user' => $this->user->serialise(),
        ];
    }
}
