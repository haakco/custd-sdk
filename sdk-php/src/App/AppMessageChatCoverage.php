<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessageChatCoverage
{
    public function __construct(
        public string $chatUuid,
        public string $source,
        public string $kind,
        public ?string $name,
        public int $messages,
        public string $oldestMessageAt,
        public string $newestMessageAt,
        public int $attachmentsStored,
        public int $openConflicts,
        public AppMessageChatSources $sources,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'chatUuid'),
            Fields::string($payload, 'source'),
            Fields::string($payload, 'kind'),
            Fields::optionalString($payload, 'name'),
            Fields::integer($payload, 'messages'),
            Fields::string($payload, 'oldestMessageAt'),
            Fields::string($payload, 'newestMessageAt'),
            Fields::integer($payload, 'attachmentsStored'),
            Fields::integer($payload, 'openConflicts'),
            AppMessageChatSources::fromPayload(Fields::object($payload, 'sources')),
        );
    }
}
