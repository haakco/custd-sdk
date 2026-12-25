<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * HTTP error returned by an OAuth endpoint, keeping the status code and parsed RFC 6749 error code.
 *
 * @internal
 */
final class NativeOAuthHttpException extends \RuntimeException
{
    public function __construct(
        public readonly int $status,
        public readonly string $oauthError,
        string $message,
    ) {
        parent::__construct($message, $status);
    }
}
