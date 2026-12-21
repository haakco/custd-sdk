<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

final readonly class SourceMapUploadRequest
{
    public function __construct(
        public string $artifactPath,
        public string $content,
        public string $releaseName,
        public string $siteUuid,
    ) {
    }

    /** @return array{artifactPath: string, content: string, releaseName: string, siteUuid: string} */
    public function serialise(): array
    {
        return [
            'artifactPath' => $this->artifactPath,
            'content' => $this->content,
            'releaseName' => $this->releaseName,
            'siteUuid' => $this->siteUuid,
        ];
    }
}
