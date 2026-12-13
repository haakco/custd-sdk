<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One database of the environment. It carries no credential. */
final readonly class DatabaseStatus
{
    /** @param list<string> $extensions */
    public function __construct(
        public string $name,
        public string $engine,
        public array $extensions,
        public ?string $retirementStatus = null,
        public ?string $retirementFailure = null,
        public ?DatabaseBackup $backup = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $backup = Fields::optionalObject($payload, 'backup');

        return new self(
            Fields::string($payload, 'name'),
            Fields::string($payload, 'engine'),
            Fields::optionalStrings($payload, 'extensions') ?? [],
            Fields::optionalString($payload, 'retirementStatus'),
            Fields::optionalString($payload, 'retirementFailure'),
            $backup !== null ? DatabaseBackup::fromPayload($backup) : null,
        );
    }
}
