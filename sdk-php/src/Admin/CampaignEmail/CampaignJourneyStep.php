<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Admin\EmailRelay\CampaignTestSelection;
use HaakCo\Custd\Fields;

/**
 * One step of a journey; see {@see CampaignJourneyStepKind}. Steps run in order. Half the contacts get
 * $emailB when it is set. $waitHours counts from when the email before it was sent. $otherwise is the
 * later step for an unmet condition; leave it out to end the journey.
 */
final readonly class CampaignJourneyStep
{
    public function __construct(
        public string $id,
        public string $kind,
        public ?CampaignTestSelection $email = null,
        public ?CampaignTestSelection $emailB = null,
        public ?int $waitHours = null,
        public ?string $event = null,
        public ?string $segmentId = null,
        public ?string $otherwise = null,
        public ?int $minScore = null,
        public ?string $messageTitle = null,
        public ?string $messageBody = null,
        public ?string $webhookEvent = null,
        public ?string $connectorId = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $email = Fields::optionalObject($payload, 'email');
        $emailB = Fields::optionalObject($payload, 'emailB');

        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'kind'),
            $email === null ? null : CampaignTestSelection::fromPayload($email),
            $emailB === null ? null : CampaignTestSelection::fromPayload($emailB),
            Fields::optionalInteger($payload, 'waitHours'),
            Fields::optionalString($payload, 'event'),
            Fields::optionalString($payload, 'segmentId'),
            Fields::optionalString($payload, 'otherwise'),
            Fields::optionalInteger($payload, 'minScore'),
            Fields::optionalString($payload, 'messageTitle'),
            Fields::optionalString($payload, 'messageBody'),
            Fields::optionalString($payload, 'webhookEvent'),
            Fields::optionalString($payload, 'connectorId'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return array_filter([
            'id' => $this->id,
            'kind' => $this->kind,
            'email' => $this->email?->serialise(),
            'emailB' => $this->emailB?->serialise(),
            'waitHours' => $this->waitHours,
            'event' => $this->event,
            'segmentId' => $this->segmentId,
            'otherwise' => $this->otherwise,
            'minScore' => $this->minScore,
            'messageTitle' => $this->messageTitle,
            'messageBody' => $this->messageBody,
            'webhookEvent' => $this->webhookEvent,
            'connectorId' => $this->connectorId,
        ], static fn (mixed $value): bool => $value !== null);
    }
}
