<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** MembershipRolesSetRequest replaces a membership's roles with 1 to 20 role slugs. */
final readonly class MembershipRolesSetRequest
{
    /** @param list<string> $roles */
    public function __construct(
        public array $roles,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        return [
            'roles' => $this->roles,
        ];
    }
}
