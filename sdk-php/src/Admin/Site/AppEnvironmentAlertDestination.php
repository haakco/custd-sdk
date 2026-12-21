<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Admin\Notification\AlertMember;
use HaakCo\Custd\Fields;

final readonly class AppEnvironmentAlertDestination
{
    /**
     * @param list<AlertMember> $recipients
     */
    public function __construct(
        public string $environmentId,
        public array $recipients,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'environmentId'),
            AlertMember::listFrom($payload, 'recipients'),
        );
    }
}
