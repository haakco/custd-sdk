<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

use HaakCo\Custd\Fields;

/** List of app notification templates. */
final readonly class NotificationTemplateListResponse
{
    /**
     * @param list<NotificationTemplate> $templates
     */
    public function __construct(
        public array $templates,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $templates = [];
        foreach (Fields::objects($payload, 'templates') as $row) {
            $templates[] = NotificationTemplate::fromPayload($row);
        }

        return new self($templates);
    }
}
