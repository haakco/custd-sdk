<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppPrincipalAuthorityDecision is Custd's current answer. A refusal has authorized false and one reason: not_member,
 * suspended, app_access_revoked or unknown_principal.
 */
final readonly class AppPrincipalAuthorityDecision
{
    public const AUTHORIZED = 'authorized';
    public const NOT_MEMBER = 'not_member';
    public const SUSPENDED = 'suspended';
    public const APP_ACCESS_REVOKED = 'app_access_revoked';
    public const UNKNOWN_PRINCIPAL = 'unknown_principal';

    public function __construct(
        public bool $authorized,
        public string $reason,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'authorized'),
            Fields::string($payload, 'reason'),
        );
    }
}
