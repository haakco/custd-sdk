<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDomainMoveWarning flags a concrete risk observed before or during a domain move. */
final readonly class SiteDomainMoveWarning
{
    /**
     * @param SiteDomainMoveWarningCode::* $code
     */
    public function __construct(
        public string $code,
        public string $message,
        public string $detectedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'code'),
            Fields::string($payload, 'message'),
            Fields::string($payload, 'detectedAt'),
        );
    }
}
