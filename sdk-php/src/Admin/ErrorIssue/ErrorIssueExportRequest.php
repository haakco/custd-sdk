<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

final readonly class ErrorIssueExportRequest
{
    /**
     * @param ErrorIssueExportFormat::* $format
     */
    public function __construct(
        public string $format,
        public ?string $appEnvironmentId = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        $body = ['format' => $this->format];
        if ($this->appEnvironmentId !== null && $this->appEnvironmentId !== '') {
            $body['appEnvironmentId'] = $this->appEnvironmentId;
        }

        return $body;
    }
}
