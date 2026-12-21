<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteRegistrationPeriod is a change-only stretch of time during which RDAP metadata stayed identical. */
final readonly class SiteRegistrationPeriod
{
    /**
     * @param list<string> $statuses
     * @param list<string> $nameservers
     */
    public function __construct(
        public string $domain,
        public array $statuses,
        public array $nameservers,
        public bool $fromStart,
        public string $startedAt,
        public string $confirmedAt,
        public ?string $source = null,
        public ?string $registrar = null,
        public ?string $createdAt = null,
        public ?string $expiresAt = null,
        public ?string $endedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'domain'),
            Fields::optionalStrings($payload, 'statuses') ?? [],
            Fields::optionalStrings($payload, 'nameservers') ?? [],
            Fields::boolean($payload, 'fromStart'),
            Fields::string($payload, 'startedAt'),
            Fields::string($payload, 'confirmedAt'),
            Fields::optionalString($payload, 'source'),
            Fields::optionalString($payload, 'registrar'),
            Fields::optionalString($payload, 'createdAt'),
            Fields::optionalString($payload, 'expiresAt'),
            Fields::optionalString($payload, 'endedAt'),
        );
    }
}
