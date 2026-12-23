<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/** A platform-wide audit of live app server credentials; problems lists each whose scopes are empty or unreadable. */
final readonly class AppServerCredentialScopeAudit
{
    /** @param list<AppServerCredentialScopeAuditItem> $problems */
    public function __construct(
        public int $totalChecked,
        public int $problemCount,
        public array $problems,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'totalChecked'),
            Fields::integer($payload, 'problemCount'),
            array_map(AppServerCredentialScopeAuditItem::fromPayload(...), Fields::objects($payload, 'problems')),
        );
    }
}
