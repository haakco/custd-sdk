<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

final readonly class ReleaseCommitRequest
{
    public function __construct(
        public string $commitSha,
        public string $releaseName,
        public string $repository,
        public ?string $activeUntil = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        $body = [
            'commitSha' => $this->commitSha,
            'releaseName' => $this->releaseName,
            'repository' => $this->repository,
        ];
        if ($this->activeUntil !== null && $this->activeUntil !== '') {
            $body['activeUntil'] = $this->activeUntil;
        }

        return $body;
    }
}
