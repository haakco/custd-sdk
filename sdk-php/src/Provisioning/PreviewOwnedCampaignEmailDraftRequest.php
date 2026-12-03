<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

final readonly class PreviewOwnedCampaignEmailDraftRequest
{
    /**
     * @param array<string, string> $values
     */
    public function __construct(
        public string $ownerSubject,
        public CampaignDraftSource $source,
        public array $values,
    ) {
    }

    /**
     * @return array{ownerSubject: string, source: array{sourceFormat: string, markup: string, subject: string, previewText: string, text: string, variables: \stdClass}, values: \stdClass}
     */
    public function serialise(): array
    {
        return [
            'ownerSubject' => $this->ownerSubject,
            'source' => $this->source->serialise(),
            'values' => (object) $this->values,
        ];
    }
}
