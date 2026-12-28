<?php

declare(strict_types=1);

namespace App\Services;

final class TaskException extends \RuntimeException
{
    public function __construct(
        public readonly int $statusCode,
        public readonly string $errorCode,
        string $message = '',
        ?\Throwable $previous = null,
    ) {
        parent::__construct($message !== '' ? $message : $errorCode, 0, $previous);
    }

    public static function unauthorized(?\Throwable $previous = null): self
    {
        return new self(401, 'unauthorized', 'unauthorized', $previous);
    }

    public static function forbidden(string $errorCode = 'administrator_required'): self
    {
        return new self(403, $errorCode, $errorCode);
    }

    public static function notFound(string $errorCode = 'not_found'): self
    {
        return new self(404, $errorCode, $errorCode);
    }

    public static function badRequest(string $errorCode): self
    {
        return new self(400, $errorCode, $errorCode);
    }

    public static function payloadTooLarge(string $errorCode = 'payload_too_large'): self
    {
        return new self(413, $errorCode, $errorCode);
    }
}
