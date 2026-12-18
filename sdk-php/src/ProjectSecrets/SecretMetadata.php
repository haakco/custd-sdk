<?php

declare(strict_types=1);

namespace HaakCo\Custd\ProjectSecrets;

use HaakCo\Custd\Fields;

/** Redacted project secret metadata (never carries secret plaintext). */
final readonly class SecretMetadata
{
    /**
     * @param list<BindingMetadata> $bindings
     */
    public function __construct(
        public string $secretId,
        public string $companyId,
        public string $projectId,
        public string $environmentId,
        public string $name,
        public string $purpose,
        public string $createdAt,
        public string $updatedAt,
        public array $bindings,
        public ?string $currentVersionId = null,
        public ?int $currentVersionNumber = null,
        public ?string $keyId = null,
        public ?int $byteSize = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $bindings = [];
        foreach (Fields::objects($payload, 'bindings') as $row) {
            $bindings[] = BindingMetadata::fromPayload($row);
        }

        return new self(
            Fields::string($payload, 'secretId'),
            Fields::string($payload, 'companyId'),
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'purpose'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            $bindings,
            Fields::optionalString($payload, 'currentVersionId'),
            Fields::optionalInteger($payload, 'currentVersionNumber'),
            Fields::optionalString($payload, 'keyId'),
            Fields::optionalInteger($payload, 'byteSize'),
        );
    }
}
