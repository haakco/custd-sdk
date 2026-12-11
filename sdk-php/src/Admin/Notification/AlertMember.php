<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Notification;

use HaakCo\Custd\Fields;

/** AlertMember is a company member an email alert can be sent to. */
final readonly class AlertMember
{
    public function __construct(
        public string $userUuid,
        public string $name,
        public string $email,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'userUuid'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'email'),
        );
    }

    /**
     * Decode an optional member list; null or absent is no members.
     *
     * @return list<self>
     */
    public static function listFrom(\stdClass $payload, string $key): array
    {
        return array_map(self::fromPayload(...), Fields::optionalObjects($payload, $key) ?? []);
    }
}
