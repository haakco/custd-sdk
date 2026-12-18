<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

use HaakCo\Custd\Fields;

/** Rendered preview output of an app notification template. */
final readonly class RenderedTemplate
{
    public function __construct(
        public string $channel,
        public string $text,
        public ?string $subject = null,
        public ?string $html = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'channel'),
            Fields::string($payload, 'text'),
            Fields::optionalString($payload, 'subject'),
            Fields::optionalString($payload, 'html'),
        );
    }
}
