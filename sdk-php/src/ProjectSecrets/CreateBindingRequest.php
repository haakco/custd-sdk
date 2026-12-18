<?php

declare(strict_types=1);

namespace HaakCo\Custd\ProjectSecrets;

/** Request payload to bind a consumer service and scope reference to a project secret. */
final readonly class CreateBindingRequest
{
    public function __construct(
        public string $consumerService,
        public string $scopeRef,
        public ?string $companyId = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'consumerService' => $this->consumerService,
            'scopeRef' => $this->scopeRef,
        ];
        if ($this->companyId !== null) {
            $payload['companyId'] = $this->companyId;
        }

        return $payload;
    }
}
