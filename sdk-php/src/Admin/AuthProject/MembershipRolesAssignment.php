<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** MembershipRolesAssignment is the roles a membership holds and the permissions they grant together. */
final readonly class MembershipRolesAssignment
{
    /**
     * @param list<string> $roles
     * @param list<string> $permissions
     */
    public function __construct(
        public string $projectId,
        public string $environmentId,
        public string $membershipId,
        public string $organisationId,
        public string $primaryRole,
        public array $roles,
        public array $permissions,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $payload = Fields::jsonObject($payload, 'auth-project membership roles');

        return new self(
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'membershipId'),
            Fields::string($payload, 'organisationId'),
            Fields::string($payload, 'primaryRole'),
            Fields::strings($payload, 'roles'),
            Fields::strings($payload, 'permissions'),
        );
    }
}
