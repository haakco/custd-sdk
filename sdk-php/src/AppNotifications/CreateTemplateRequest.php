<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

/** Request payload to create an immutable app notification template version. */
final readonly class CreateTemplateRequest
{
    /**
     * @param list<string> $declaredVariables
     */
    public function __construct(
        public string $templateKey,
        public string $channel,
        public string $bodyTemplate,
        public array $declaredVariables,
        public ?string $subjectTemplate = null,
        public ?string $htmlTemplate = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'templateKey' => $this->templateKey,
            'channel' => $this->channel,
            'bodyTemplate' => $this->bodyTemplate,
            'declaredVariables' => $this->declaredVariables,
        ];
        if ($this->subjectTemplate !== null) {
            $payload['subjectTemplate'] = $this->subjectTemplate;
        }
        if ($this->htmlTemplate !== null) {
            $payload['htmlTemplate'] = $this->htmlTemplate;
        }

        return $payload;
    }
}
