<?php

declare(strict_types=1);

namespace HaakCo\Custd\ProjectSecrets;

use HaakCo\Custd\Fields;

/** Consumer binding metadata for a project secret. */
final readonly class BindingMetadata
{
    public function __construct(
        public string $bindingId,
        public string $secretId,
        public string $companyId,
        public string $projectId,
        public string $environmentId,
        public string $consumerService,
        public string $scopeRef,
        public string $createdAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'bindingId'),
            Fields::string($payload, 'secretId'),
            Fields::string($payload, 'companyId'),
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'consumerService'),
            Fields::string($payload, 'scopeRef'),
            Fields::string($payload, 'createdAt'),
        );
    }
}
