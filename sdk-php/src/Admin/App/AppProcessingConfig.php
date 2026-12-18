<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/** Effective app processing configuration and current month spend. */
final readonly class AppProcessingConfig
{
    /**
     * @param list<AppProcessingDocumentCategory> $categories
     */
    public function __construct(
        public string $appSlug,
        public bool $visionOptedIn,
        public int $monthlyCapMicrosUsd,
        public int $platformMaxCapMicrosUsd,
        public array $categories,
        public int $currentMonthSpendMicrosUsd,
        public ?string $preferredProvider = null,
        public ?string $preferredModel = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $categories = [];
        foreach (Fields::objects($payload, 'categories') as $row) {
            $categories[] = AppProcessingDocumentCategory::fromPayload($row);
        }

        return new self(
            Fields::string($payload, 'appSlug'),
            Fields::boolean($payload, 'visionOptedIn'),
            Fields::integer($payload, 'monthlyCapMicrosUsd'),
            Fields::integer($payload, 'platformMaxCapMicrosUsd'),
            $categories,
            Fields::integer($payload, 'currentMonthSpendMicrosUsd'),
            Fields::optionalString($payload, 'preferredProvider'),
            Fields::optionalString($payload, 'preferredModel'),
        );
    }
}
