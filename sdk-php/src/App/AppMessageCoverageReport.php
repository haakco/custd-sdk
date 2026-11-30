<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * What the archive holds, what is missing and what is still recovering. status is complete, partial,
 * stale or unavailable; reasons say why it is not complete. chats lists chats behind their best source first.
 */
final readonly class AppMessageCoverageReport
{
    /**
     * @param list<string> $reasons
     * @param list<AppMessageSourceCoverage> $sources
     * @param list<AppMessageConflictCoverage> $conflicts
     * @param list<AppMessageChatCoverage> $chats
     */
    public function __construct(
        public string $status,
        public array $reasons,
        public string $generatedAt,
        public AppMessageCoverageSummary $summary,
        public array $sources,
        public AppMessageAttachmentCoverage $attachments,
        public array $conflicts,
        public AppMessageConnectorStatus $connector,
        public array $chats,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'status'),
            Fields::strings($payload, 'reasons'),
            Fields::string($payload, 'generatedAt'),
            AppMessageCoverageSummary::fromPayload(Fields::object($payload, 'summary')),
            array_map(AppMessageSourceCoverage::fromPayload(...), Fields::objects($payload, 'sources')),
            AppMessageAttachmentCoverage::fromPayload(Fields::object($payload, 'attachments')),
            array_map(AppMessageConflictCoverage::fromPayload(...), Fields::objects($payload, 'conflicts')),
            AppMessageConnectorStatus::fromPayload(Fields::object($payload, 'connector')),
            array_map(AppMessageChatCoverage::fromPayload(...), Fields::objects($payload, 'chats')),
        );
    }
}
