<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

/**
 * A failure Custd is told about. The exception before it is only for the app.
 *
 * @internal
 */
final class CallException extends \RuntimeException
{
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        ?\Throwable $previous = null,
    ) {
        parent::__construct($message, 0, $previous);
    }

    public static function invalidRequest(?\Throwable $previous = null): self
    {
        return new self(400, 'invalid_request', 'The request is not a workflow call.', $previous);
    }

    public static function notHandled(): self
    {
        return new self(501, 'not_handled', 'The app does not take this kind of call.');
    }

    public static function invalidAnswer(string $message, ?\Throwable $previous = null): self
    {
        return new self(500, 'invalid_answer', $message, $previous);
    }

    public static function storeFailed(\Throwable $previous): self
    {
        return new self(500, 'result_store_failed', 'The app could not reach its saved results.', $previous);
    }
}
