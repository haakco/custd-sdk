<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * Active verification challenge returned when email or phone verification starts.
 */
final readonly class ContactVerificationChallengeResponse
{
    public const KIND_EMAIL = 'email';

    public const KIND_PHONE = 'phone';

    public function __construct(
        public string $contactKind,
        public string $linkId,
        public string $destination,
        public string $expiresAt,
        public string $lastSentAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $kind = Fields::string($payload, 'contactKind');
        if ($kind !== self::KIND_EMAIL && $kind !== self::KIND_PHONE) {
            throw new \UnexpectedValueException('custd: invalid contact verification challenge contactKind');
        }

        return new self(
            $kind,
            Fields::string($payload, 'linkId'),
            Fields::string($payload, 'destination'),
            Fields::string($payload, 'expiresAt'),
            Fields::string($payload, 'lastSentAt'),
        );
    }
}
