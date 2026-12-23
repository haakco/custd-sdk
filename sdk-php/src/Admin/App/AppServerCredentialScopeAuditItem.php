<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/** One app server credential whose scope list is empty or unreadable, and why. */
final readonly class AppServerCredentialScopeAuditItem
{
    /** @param list<string> $scopes */
    public function __construct(
        public string $companySlug,
        public string $clientId,
        public string $projectId,
        public string $environmentId,
        public string $appSlug,
        public array $scopes,
        public string $issue,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'companySlug'),
            Fields::string($payload, 'clientId'),
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'appSlug'),
            Fields::strings($payload, 'scopes'),
            Fields::string($payload, 'issue'),
        );
    }
}
