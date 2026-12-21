<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** Registry lookup. An absent expiry date means the registry did not supply one. */
final readonly class SiteRegistration
{
    /**
     * @param list<string> $statuses
     * @param list<string> $nameservers
     */
    public function __construct(
        public string $domain,
        public ?string $source,
        public string $readAt,
        public ?string $expiresAt,
        public ?string $registrar = null,
        public ?string $createdAt = null,
        public array $statuses = [],
        public array $nameservers = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'domain'),
            Fields::optionalString($payload, 'source'),
            Fields::string($payload, 'readAt'),
            Fields::optionalString($payload, 'expiresAt'),
            Fields::optionalString($payload, 'registrar'),
            Fields::optionalString($payload, 'createdAt'),
            Fields::optionalStrings($payload, 'statuses') ?? [],
            Fields::optionalStrings($payload, 'nameservers') ?? [],
        );
    }
}
