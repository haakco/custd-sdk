<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSPeriod is a stretch of time during which one record's answer stayed the same. */
final readonly class SiteDNSPeriod
{
    /**
     * @param SiteDNSRecordKind::* $recordKind
     * @param list<string> $contents empty while there was no record
     * @param SiteDNSAnswerState::* $state
     * @param bool $fromStart true for the answer when watching began, which may be older than startedAt
     * @param string $confirmedAt the last check that saw this answer
     * @param string|null $endedAt null while it is the current answer
     */
    public function __construct(
        public string $host,
        public string $recordKind,
        public array $contents,
        public string $state,
        public bool $fromStart,
        public string $startedAt,
        public string $confirmedAt,
        public ?string $endedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'host'),
            Fields::string($payload, 'recordKind'),
            Fields::strings($payload, 'contents'),
            Fields::string($payload, 'state'),
            Fields::boolean($payload, 'fromStart'),
            Fields::string($payload, 'startedAt'),
            Fields::string($payload, 'confirmedAt'),
            Fields::optionalString($payload, 'endedAt'),
        );
    }
}
