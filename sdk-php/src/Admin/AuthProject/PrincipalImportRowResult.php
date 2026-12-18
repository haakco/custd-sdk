<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** Outcome for one imported application principal row. */
final readonly class PrincipalImportRowResult
{
    public function __construct(
        public int $row,
        public string $email,
        public string $status,
        public ?string $principalId = null,
        public ?string $reason = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'row'),
            Fields::string($payload, 'email'),
            Fields::string($payload, 'status'),
            Fields::optionalString($payload, 'principalId'),
            Fields::optionalString($payload, 'reason'),
        );
    }
}
