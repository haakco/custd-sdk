<?php

declare(strict_types=1);

namespace HaakCo\Custd\Reviews;

use HaakCo\Custd\Fields;

/** Tells your app about a decision on one of its reviews. */
final readonly class ReviewDecisionCall
{
    /**
     * @param string $repeatKey The same for every attempt to tell you about this decision.
     * @param bool $coversMatching True when it counts for everything with this type and fingerprint, whatever the
     *     reference.
     * @param ReviewDecision $decision Never has a webhook. Ignore one whose number is lower than what you already
     *     have for this review.
     * @param string|null $reference What the decision was given on. Null once that review is erased.
     */
    public function __construct(
        public string $repeatKey,
        public int $attempt,
        public string $environmentUuid,
        public string $typeKey,
        public string $fingerprint,
        public bool $coversMatching,
        public ReviewDecision $decision,
        public ?string $reference = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'repeatKey'),
            Fields::integer($payload, 'attempt'),
            Fields::string($payload, 'environmentUuid'),
            Fields::string($payload, 'typeKey'),
            Fields::string($payload, 'fingerprint'),
            Fields::boolean($payload, 'coversMatching'),
            ReviewDecision::fromPayload(Fields::object($payload, 'decision')),
            Fields::optionalString($payload, 'reference'),
        );
    }
}
