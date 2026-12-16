<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Impersonation;

use HaakCo\Custd\Fields;

/**
 * ImpersonationSessionEnd is the state a stop or terminate left the session in: stopped or terminated.
 */
final readonly class ImpersonationSessionEnd
{
    public function __construct(
        public string $sessionUuid,
        public string $state,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'sessionUuid'),
            Fields::string($payload, 'state'),
        );
    }
}
