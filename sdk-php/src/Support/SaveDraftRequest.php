<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to save or update the caller's draft reply or note on a ticket. */
final readonly class SaveDraftRequest
{
    public function __construct(
        public string $kindSlug,
        public string $text,
        public ?string $writtenBy = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['kindSlug' => $this->kindSlug, 'text' => $this->text];
        if ($this->writtenBy !== null && $this->writtenBy !== '') {
            $out['writtenBy'] = $this->writtenBy;
        }

        return $out;
    }
}
