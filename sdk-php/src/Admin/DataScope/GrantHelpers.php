<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DataScope;

/** What Grant offers beside its fields. */
trait GrantHelpers
{
    /** The closed data actions. */
    public const ACTIONS = ['read', 'write'];

    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if (!in_array($this->action, self::ACTIONS, true)) {
            throw new \InvalidArgumentException(
                'custd: data scope action must be one of ' . implode(', ', self::ACTIONS)
            );
        }
    }
}
