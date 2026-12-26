<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * The signed-in person a verified application access token acts for.
 *
 * Subject is the stable application principal ID: key accounts by (issuer, subject).
 * OrganisationId is the one organisation this token was issued for.
 */
final readonly class ApplicationPrincipal
{
    /**
     * @param list<string> $roles
     * @param list<string> $permissions
     * @param list<string> $amr
     * @param list<string> $groups
     */
    public function __construct(
        public string $subject,
        public string $environmentId,
        public string $organisationId,
        public string $role,
        public array $roles,
        public array $permissions,
        public string $acr,
        public ?\DateTimeImmutable $authTime,
        public array $amr,
        public array $groups,
        public \DateTimeImmutable $expiresAt,
    ) {
    }

    /** Reports whether the principal holds $permission. */
    public function hasPermission(string $permission): bool
    {
        return $permission !== '' && in_array($permission, $this->permissions, true);
    }

    /** Reports whether the principal holds at least one permission in $permissions. */
    public function hasAnyPermission(string ...$permissions): bool
    {
        foreach ($permissions as $permission) {
            if ($this->hasPermission($permission)) {
                return true;
            }
        }

        return false;
    }

    /** Reports whether the principal holds every permission in $permissions. */
    public function hasAllPermissions(string ...$permissions): bool
    {
        foreach ($permissions as $permission) {
            if (!$this->hasPermission($permission)) {
                return false;
            }
        }

        return true;
    }
}
