<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\OAuth;

use HaakCo\Custd\Fields;

final readonly class OAuthClientRecord
{
    /**
     * $roles are the role slugs a tenant machine credential holds; $permissions, when not empty,
     * narrows it to that subset of their permissions.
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
        public ?string $createdAt = null,
        public array $roles = [],
        public array $permissions = [],
        public ?string $displayName = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'clientId'),
            Fields::string($payload, 'companySlug'),
            Fields::string($payload, 'profile'),
            Fields::strings($payload, 'scopes'),
            Fields::optionalString($payload, 'environment'),
            Fields::optionalString($payload, 'purposeProfile'),
            Fields::optionalString($payload, 'createdAt'),
            Fields::optionalStrings($payload, 'roles') ?? [],
            Fields::optionalStrings($payload, 'permissions') ?? [],
            Fields::optionalString($payload, 'displayName'),
        );
    }
}
