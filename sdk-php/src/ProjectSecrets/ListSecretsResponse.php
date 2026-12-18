<?php

declare(strict_types=1);

namespace HaakCo\Custd\ProjectSecrets;

use HaakCo\Custd\Fields;

/** List of redacted project secret metadata records. */
final readonly class ListSecretsResponse
{
    /**
     * @param list<SecretMetadata> $secrets
     */
    public function __construct(
        public array $secrets,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $secrets = [];
        foreach (Fields::objects($payload, 'secrets') as $row) {
            $secrets[] = SecretMetadata::fromPayload($row);
        }

        return new self($secrets);
    }
}
