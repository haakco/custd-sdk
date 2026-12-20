<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** One row for importing an application principal into an auth project environment. */
final readonly class PrincipalImportRow
{
    /**
     * @param list<string>|null $roles
     */
    public function __construct(
        public string $email,
        public ?string $firstName = null,
        public ?string $lastName = null,
        public ?string $passwordHash = null,
        public ?string $role = null,
        public ?array $roles = null,
        public ?string $organisationId = null,
        public ?string $organisationSlug = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['email' => $this->email];
        if ($this->firstName !== null) {
            $payload['firstName'] = $this->firstName;
        }
        if ($this->lastName !== null) {
            $payload['lastName'] = $this->lastName;
        }
        if ($this->passwordHash !== null) {
            $payload['passwordHash'] = $this->passwordHash;
        }
        if ($this->role !== null) {
            $payload['role'] = $this->role;
        }
        if ($this->roles !== null) {
            $payload['roles'] = $this->roles;
        }
        if ($this->organisationId !== null) {
            $payload['organisationId'] = $this->organisationId;
        }
        if ($this->organisationSlug !== null) {
            $payload['organisationSlug'] = $this->organisationSlug;
        }

        return $payload;
    }
}
