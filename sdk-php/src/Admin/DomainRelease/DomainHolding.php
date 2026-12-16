<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DomainRelease;

use HaakCo\Custd\Fields;

/**
 * One company's hold of a name on one surface. `surface` is a DomainHoldingSurface, `state` a DomainHoldingState
 * and `inUse` a DomainHoldingInUse. `reference` is the surface's own id for it; `stops` says what stops working for
 * the holder and `permanent` what cannot be undone, if anything. `inUse` and `inUseDetail` say why it cannot be
 * released now.
 */
final readonly class DomainHolding
{
    public function __construct(
        public string $companySlug,
        public string $companyName,
        public string $surface,
        public string $reference,
        public string $state,
        public ?string $inUse,
        public ?string $inUseDetail,
        public string $stops,
        public ?string $permanent,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'companySlug'),
            Fields::string($payload, 'companyName'),
            Fields::string($payload, 'surface'),
            Fields::string($payload, 'reference'),
            Fields::string($payload, 'state'),
            Fields::optionalString($payload, 'inUse'),
            Fields::optionalString($payload, 'inUseDetail'),
            Fields::string($payload, 'stops'),
            Fields::optionalString($payload, 'permanent'),
        );
    }
}
