<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/** Request payload to update an app's processing configuration. */
final readonly class AppProcessingConfigUpdateRequest
{
    /**
     * @param list<AppProcessingDocumentCategory> $categories
     */
    public function __construct(
        public bool $visionOptedIn,
        public int $monthlyCapMicrosUsd,
        public array $categories,
        public ?string $preferredProvider = null,
        public ?string $preferredModel = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'visionOptedIn' => $this->visionOptedIn,
            'monthlyCapMicrosUsd' => $this->monthlyCapMicrosUsd,
            'categories' => array_map(
                static fn (AppProcessingDocumentCategory $category): array => $category->serialise(),
                $this->categories,
            ),
        ];
        if ($this->preferredProvider !== null) {
            $payload['preferredProvider'] = $this->preferredProvider;
        }
        if ($this->preferredModel !== null) {
            $payload['preferredModel'] = $this->preferredModel;
        }

        return $payload;
    }
}
