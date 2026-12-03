<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

/** Source content for a campaign email draft preview. */
final readonly class CampaignDraftSource
{
    /**
     * @param array<string, string> $variables
     */
    public function __construct(
        public string $sourceFormat,
        public string $markup,
        public string $subject,
        public string $previewText,
        public string $text,
        public array $variables,
    ) {
    }

    /**
     * @return array{sourceFormat: string, markup: string, subject: string, previewText: string, text: string, variables: \stdClass}
     */
    public function serialise(): array
    {
        return [
            'sourceFormat' => $this->sourceFormat,
            'markup' => $this->markup,
            'subject' => $this->subject,
            'previewText' => $this->previewText,
            'text' => $this->text,
            'variables' => (object) $this->variables,
        ];
    }
}
