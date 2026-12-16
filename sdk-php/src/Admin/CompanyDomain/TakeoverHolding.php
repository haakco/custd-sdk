<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

use HaakCo\Custd\Fields;

/**
 * One name under the domain another company holds, and whether it can be taken. `surface` is a
 * DomainHoldingSurface, `state` a DomainHoldingState and `refusal` a TakeoverRefusal, null when it can be taken.
 * The holder is named by its company name only; `stops` says what stops working for it and `permanent` what
 * cannot be undone, if anything.
 */
final readonly class TakeoverHolding
{
    public function __construct(
        public string $name,
        public string $companyName,
        public string $surface,
        public string $state,
        public ?string $refusal,
        public ?string $refusalDetail,
        public string $stops,
        public ?string $permanent,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'name'),
            Fields::string($payload, 'companyName'),
            Fields::string($payload, 'surface'),
            Fields::string($payload, 'state'),
            Fields::optionalString($payload, 'refusal'),
            Fields::optionalString($payload, 'refusalDetail'),
            Fields::string($payload, 'stops'),
            Fields::optionalString($payload, 'permanent'),
        );
    }
}
