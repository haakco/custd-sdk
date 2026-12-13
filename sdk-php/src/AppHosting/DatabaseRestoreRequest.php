<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** Request to overwrite the app's live database from one finished export. confirm must be true. */
final readonly class DatabaseRestoreRequest
{
    public function __construct(
        public string $exportId,
        public bool $confirm,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $exportId = trim($this->exportId);
        if ($exportId === '') {
            throw new \InvalidArgumentException('custd: app hosting database restore needs an export id');
        }

        return [
            'exportId' => $exportId,
            'confirm' => $this->confirm,
        ];
    }
}
