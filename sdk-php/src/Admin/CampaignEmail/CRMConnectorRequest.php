<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class CRMConnectorRequest
{
    /** @param array<string, string>|null $fieldMapping */
    public function __construct(
        public string $name,
        public string $endpointUrl,
        public ?string $authHeaderName = null,
        public ?string $credential = null,
        public ?bool $clearCredential = null,
        public ?array $fieldMapping = null,
        public ?bool $enabled = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return array_filter([
            'name' => $this->name,
            'endpointUrl' => $this->endpointUrl,
            'authHeaderName' => $this->authHeaderName,
            'credential' => $this->credential,
            'clearCredential' => $this->clearCredential,
            'fieldMapping' => $this->fieldMapping === null ? null : (object) $this->fieldMapping,
            'enabled' => $this->enabled,
        ], static fn (mixed $value): bool => $value !== null);
    }
}
