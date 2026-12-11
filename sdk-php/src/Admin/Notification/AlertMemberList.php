<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Notification;

/** AlertMemberList is every current company member an email alert can be sent to. */
final readonly class AlertMemberList
{
    /** @param list<AlertMember> $members */
    public function __construct(
        public array $members,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(AlertMember::listFrom($payload, 'members'));
    }
}
