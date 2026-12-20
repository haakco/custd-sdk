<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

use HaakCo\Custd\Fields;

/** Immutable app notification template version returned by notification-api. */
final readonly class NotificationTemplate
{
    /**
     * @param list<string> $declaredVariables
     */
    public function __construct(
        public string $id,
        public string $appSlug,
        public string $projectId,
        public string $environmentId,
        public string $templateKey,
        public int $version,
        public string $channel,
        public string $bodyTemplate,
        public array $declaredVariables,
        public string $digestSha256,
        public string $createdAt,
        public ?string $subjectTemplate = null,
        public ?string $htmlTemplate = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'appSlug'),
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'templateKey'),
            Fields::integer($payload, 'version'),
            Fields::string($payload, 'channel'),
            Fields::string($payload, 'bodyTemplate'),
            Fields::strings($payload, 'declaredVariables'),
            Fields::string($payload, 'digestSha256'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'subjectTemplate'),
            Fields::optionalString($payload, 'htmlTemplate'),
        );
    }
}
