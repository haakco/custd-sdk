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
        $repeatKey = Fields::string($payload, 'repeatKey');
        $environmentUuid = Fields::string($payload, 'environmentUuid');
        $typeKey = Fields::string($payload, 'typeKey');
        $fingerprint = Fields::string($payload, 'fingerprint');
        $decision = ReviewDecision::fromPayload(Fields::object($payload, 'decision'));
        if (
            $repeatKey === ''
            || $environmentUuid === ''
            || $typeKey === ''
            || $fingerprint === ''
            || $decision->decisionUuid === ''
            || $decision->answer === ''
            || $decision->decidedAt === ''
            || $decision->reviewUuid === ''
            || $decision->decidedBy->id === ''
        ) {
            throw new \UnexpectedValueException('custd: review decision call is missing required fields');
        }

        return new self(
            $repeatKey,
            Fields::integer($payload, 'attempt'),
            $environmentUuid,
            $typeKey,
            $fingerprint,
            Fields::boolean($payload, 'coversMatching'),
            $decision,
            Fields::optionalString($payload, 'reference'),
        );
    }
}
