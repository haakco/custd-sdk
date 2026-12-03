<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

final readonly class PublishOwnedCampaignEmailRevisionRequest
{
    public function __construct(
        public string $artifactJson,
        public string $ownerSubject,
        public string $revision,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return [
            'artifactJson' => $this->artifactJson,
            'ownerSubject' => $this->ownerSubject,
            'revision' => $this->revision,
        ];
    }
}
