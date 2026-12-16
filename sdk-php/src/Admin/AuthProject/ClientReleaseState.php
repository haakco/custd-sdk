<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** ClientReleaseState is a client release's lifecycle: pending accepts uploads, verified is served as latest, withdrawn never is. */
final class ClientReleaseState
{
    public const PENDING = 'pending';
    public const VERIFIED = 'verified';
    public const WITHDRAWN = 'withdrawn';
}
