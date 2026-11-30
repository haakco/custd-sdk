<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/**
 * One edit or revoke. A revoke may name the message's provider identity (provider message ID and
 * chat address, plus author address in a group), so it suppresses a later sighting from any
 * source even before Custd has seen the message.
 */
final readonly class AppMessageMutation
{
    public function __construct(
        public string $externalId,
        public string $operationId,
        public AppMessageMutationKind $kind,
        public int $revision,
        public ?string $text = null,
        public ?string $providerMessageId = null,
        public ?string $chatAddress = null,
        public ?string $authorAddress = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'externalId' => $this->externalId,
            'operationId' => $this->operationId,
            'kind' => $this->kind->value,
            'revision' => $this->revision,
        ];

        $optional = [
            'text' => $this->text,
            'providerMessageId' => $this->providerMessageId,
            'chatAddress' => $this->chatAddress,
            'authorAddress' => $this->authorAddress,
        ];
        foreach ($optional as $field => $value) {
            if ($value !== null) {
                $payload[$field] = $value;
            }
        }

        return $payload;
    }
}
