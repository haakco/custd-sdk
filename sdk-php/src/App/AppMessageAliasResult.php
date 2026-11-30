<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** One pair's result: linked or invalid. An invalid pair changed nothing and did not block the others. */
final readonly class AppMessageAliasResult
{
    public function __construct(
        public string $address,
        public string $alias,
        public string $status,
        public int $mergedMessages,
        public ?string $errorCode = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'address'),
            Fields::string($payload, 'alias'),
            Fields::string($payload, 'status'),
            Fields::integer($payload, 'mergedMessages'),
            Fields::optionalString($payload, 'errorCode'),
        );
    }
}
