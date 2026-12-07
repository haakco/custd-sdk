<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** MailCheck is one check's result; lastResult and since are its last definite result and when that began. */
final readonly class MailCheck
{
    /**
     * @param SiteMailCheckKind::* $kind
     * @param SiteMailCheckResult::* $result
     * @param string $detail what was found, for a person to read
     * @param SiteMailCheckResult::*|null $lastResult
     */
    public function __construct(
        public string $kind,
        public string $result,
        public string $detail,
        public ?string $lastResult = null,
        public ?string $since = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'kind'),
            Fields::string($payload, 'result'),
            Fields::string($payload, 'detail'),
            Fields::optionalString($payload, 'lastResult'),
            Fields::optionalString($payload, 'since'),
        );
    }
}
