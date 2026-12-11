<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class EmailAddressCheckResult
{
    public function __construct(
        public string $input,
        public ?string $normalizedEmail,
        public EmailAddressCheckStatus $status,
        public EmailAddressCheckReason $reason,
        public bool $isRole,
        public string $checkedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'input'),
            Fields::optionalString($payload, 'normalizedEmail'),
            EmailAddressCheckStatus::from(Fields::string($payload, 'status')),
            EmailAddressCheckReason::from(Fields::string($payload, 'reason')),
            Fields::boolean($payload, 'isRole'),
            Fields::string($payload, 'checkedAt'),
        );
    }
}
