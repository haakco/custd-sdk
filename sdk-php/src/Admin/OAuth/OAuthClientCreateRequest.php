<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\OAuth;

final readonly class OAuthClientCreateRequest
{
    /**
     * A tenant machine credential without a purposeProfile sends $roles, the role slugs it holds,
     * instead of $scopes; $permissions optionally narrows it to that subset of their permissions.
     * $scopes and $profile remain for platform profiles.
     *
     * @param list<string> $scopes
     * @param list<string> $roles
     * @param list<string> $permissions
     */
    public function __construct(
        public string $clientId,
        public string $companySlug,
        public string $profile,
        public array $scopes,
        public ?string $environment = null,
        public ?string $purposeProfile = null,
        public ?string $siteUuid = null,
        public array $roles = [],
        public array $permissions = [],
        public ?string $displayName = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'clientId' => $this->clientId,
            'companySlug' => $this->companySlug,
            'profile' => $this->profile,
            'scopes' => $this->scopes,
        ];
        if ($this->environment !== null) {
            $body['environment'] = $this->environment;
        }
        if ($this->purposeProfile !== null) {
            $body['purposeProfile'] = $this->purposeProfile;
        }
        if ($this->siteUuid !== null) {
            $body['siteUuid'] = $this->siteUuid;
        }
        if ($this->roles !== []) {
            $body['roles'] = $this->roles;
        }
        if ($this->permissions !== []) {
            $body['permissions'] = $this->permissions;
        }
        if ($this->displayName !== null) {
            $body['displayName'] = $this->displayName;
        }

        return $body;
    }
}
