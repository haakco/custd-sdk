<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

/**
 * One signed-in person registered in FakeCustd.
 */
final readonly class FakePerson
{
    /**
     * @param list<string> $roles
     * @param list<string> $permissions
     */
    public function __construct(
        public string $subject,
        public string $organisationId,
        public string $role = 'member',
        public array $roles = [],
        public array $permissions = [],
        public string $email = '',
        public bool $authorized = true,
        public string $revocationReason = 'ok',
    ) {
    }
}
