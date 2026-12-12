<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\OAuth;

/**
 * The roles a tenant machine credential holds.
 */
final readonly class OAuthClientRolesRequest
{
    /**
     * $permissions narrows the credential to that subset of its roles' permissions; empty means
     * the whole roles. $capabilities are its own capabilities that are not role permissions, today
     * only site_domains.attest: null leaves them unchanged, an array (even empty) replaces them.
     *
     * @param list<string> $roles
     * @param list<string> $permissions
     * @param list<string>|null $capabilities
     */
    public function __construct(
        public array $roles,
        public array $permissions = [],
        public ?array $capabilities = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = ['roles' => $this->roles];
        if ($this->permissions !== []) {
            $body['permissions'] = $this->permissions;
        }
        if ($this->capabilities !== null) {
            $body['capabilities'] = $this->capabilities;
        }

        return $body;
    }
}
