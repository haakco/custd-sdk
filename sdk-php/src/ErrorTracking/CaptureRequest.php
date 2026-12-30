<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

final readonly class CaptureRequest
{
    public function __construct(
        public \Throwable $error,
        public CaptureMode $mode = CaptureMode::Handled,
        public ?string $correlationId = null,
        public ?string $userKeyHash = null,
        /** W3C trace the error happened in, 32 lowercase hex characters. A malformed value is ignored. */
        public ?string $traceId = null,
        /** W3C span within that trace, 16 lowercase hex characters. */
        public ?string $spanId = null,
    ) {
    }
}
