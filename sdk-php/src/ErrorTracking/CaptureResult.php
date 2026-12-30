<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

final readonly class CaptureResult
{
    /** @param null|Resend $resend Set when the report can be sent again, which the SDK does not do by itself. */
    public function __construct(public CaptureOutcome $outcome, public ?int $status = null, public ?Resend $resend = null)
    {
    }
}
