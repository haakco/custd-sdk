<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CRMSyncDelivery
{
    public function __construct(
        public string $uuid,
        public string $connectorId,
        public string $idempotencyKey,
        public string $email,
        public string $payloadHash,
        public CRMSyncDeliveryState $state,
        public int $attemptCount,
        public string $createdAt,
        public string $updatedAt,
        public ?string $journeyId = null,
        public ?string $stepId = null,
        public ?int $lastStatus = null,
        public ?string $lastErrorClass = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'connectorId'),
            Fields::string($payload, 'idempotencyKey'),
            Fields::string($payload, 'email'),
            Fields::string($payload, 'payloadHash'),
            CRMSyncDeliveryState::from(Fields::string($payload, 'state')),
            Fields::integer($payload, 'attemptCount'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'journeyId'),
            Fields::optionalString($payload, 'stepId'),
            Fields::optionalInteger($payload, 'lastStatus'),
            Fields::optionalString($payload, 'lastErrorClass'),
        );
    }
}
