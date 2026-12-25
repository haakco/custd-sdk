<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * Thrown when the issuer's signing keys could not be read, so the token could not be checked.
 * Never contains the token.
 */
final class ApplicationTokenKeysUnavailableException extends \RuntimeException
{
}
