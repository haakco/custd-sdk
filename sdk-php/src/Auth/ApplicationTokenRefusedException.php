<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * Thrown when an application access token is malformed, wrongly signed, expired,
 * or issued for another issuer, audience, or environment. Never contains the token.
 */
final class ApplicationTokenRefusedException extends \RuntimeException
{
}
