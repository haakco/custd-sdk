<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppRealtimeState names the values of AppRealtimeStatus.state.
 * A value Custd adds later still decodes as a plain string.
 */
final class AppRealtimeState
{
    public const IDLE = 'idle';
    public const LIVE = 'live';
    public const LIMITED = 'limited';
    public const UNAVAILABLE = 'unavailable';
}
