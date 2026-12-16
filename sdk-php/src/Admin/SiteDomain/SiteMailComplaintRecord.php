<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteMailComplaintRecord is one kept mail complaint summary record. */
final readonly class SiteMailComplaintRecord
{
    /**
     * @param  list<string>  $reportedDomains
     * @param  string|null  $reportedAt  RFC 3339 timestamp reported by the provider, or null when absent
     */
    public function __construct(
        public string $reportKey,
        public string $provider,
        public int $incidents,
        public array $reportedDomains,
        public string $receivedAt,
        public ?string $reportedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'reportKey'),
            Fields::string($payload, 'provider'),
            Fields::integer($payload, 'incidents'),
            Fields::strings($payload, 'reportedDomains'),
            Fields::string($payload, 'receivedAt'),
            Fields::optionalString($payload, 'reportedAt'),
        );
    }
}
