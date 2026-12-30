<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/** The answer to one delivery. */
final readonly class DeliveryAnswer
{
    /** @param null|string $retryAfter The Retry-After header as the server sent it. */
    public function __construct(public int $status, public ?string $retryAfter = null)
    {
    }
}
