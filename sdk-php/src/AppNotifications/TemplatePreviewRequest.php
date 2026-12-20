<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

/** Request payload to preview rendering an app notification template. */
final readonly class TemplatePreviewRequest
{
    /**
     * @param array<string, mixed>|null $variables
     */
    public function __construct(
        public ?string $templateKey = null,
        public ?int $version = null,
        public ?array $variables = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [];
        if ($this->templateKey !== null) {
            $payload['templateKey'] = $this->templateKey;
        }
        if ($this->version !== null) {
            $payload['version'] = $this->version;
        }
        if ($this->variables !== null) {
            $payload['variables'] = (object) $this->variables;
        }

        return $payload;
    }
}
