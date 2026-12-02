<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppPrincipalAuthorityRequest names a principal the app stored, such as a connector grant's owner. It carries no
 * token of theirs.
 */
final readonly class AppPrincipalAuthorityRequest
{
    public function __construct(
        public string $organisationId,
        public string $principalId,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'organisationId' => $this->organisationId,
            'principalId' => $this->principalId,
        ];
    }
}
