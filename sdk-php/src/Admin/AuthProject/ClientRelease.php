<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** ClientRelease is one stored client release of a hosted environment, with its manifest. */
final readonly class ClientRelease
{
    public function __construct(
        public ClientReleaseSummary $summary,
        public ClientReleaseManifest $manifest,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $object = Fields::jsonObject($payload, 'client release');

        return new self(
            ClientReleaseSummary::fromPayload($object),
            ClientReleaseManifest::fromPayload(Fields::object($object, 'manifest')),
        );
    }
}
