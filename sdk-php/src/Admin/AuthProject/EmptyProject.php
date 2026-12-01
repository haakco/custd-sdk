<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/**
 * EmptyProject is a project with no environment: give it one or delete the project.
 *
 * `companyUuid` is the company this project is persisted against; null means explicitly unbound.
 */
final readonly class EmptyProject
{
    public function __construct(
        public string $projectId = '',
        public string $slug = '',
        public string $name = '',
        public ?string $companyUuid = null,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $object = Fields::jsonObject($payload, 'auth-project without environment');

        return new self(
            Fields::string($object, 'projectId'),
            Fields::string($object, 'slug'),
            Fields::string($object, 'name'),
            Fields::optionalString($object, 'companyUuid'),
        );
    }
}
