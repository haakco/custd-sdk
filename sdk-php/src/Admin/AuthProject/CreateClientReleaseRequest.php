<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** CreateClientReleaseRequest is a new client release's version and files; Custd assigns its identifier and time. */
final readonly class CreateClientReleaseRequest
{
    /** @param list<ClientReleaseFile> $files */
    public function __construct(
        public string $version,
        public array $files,
        public ?string $minimumVersion = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'version' => $this->version,
            'files' => array_map(static fn (ClientReleaseFile $file): array => $file->serialise(), $this->files),
        ];
        if ($this->minimumVersion !== null) {
            $body['minimumVersion'] = $this->minimumVersion;
        }

        return $body;
    }
}
