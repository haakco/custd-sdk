<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessageCoverageSummary
{
    public function __construct(
        public int $chats,
        public int $chatsBehindBestSource,
        public int $messages,
        public int $unplacedMessages,
        public int $openConflicts,
        public ?string $oldestMessageAt,
        public ?string $newestMessageAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'chats'),
            Fields::integer($payload, 'chatsBehindBestSource'),
            Fields::integer($payload, 'messages'),
            Fields::integer($payload, 'unplacedMessages'),
            Fields::integer($payload, 'openConflicts'),
            Fields::optionalString($payload, 'oldestMessageAt'),
            Fields::optionalString($payload, 'newestMessageAt'),
        );
    }
}
