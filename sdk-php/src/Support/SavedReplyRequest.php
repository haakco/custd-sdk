<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** The whole of a saved reply. Fill in `{name}` yourself before sending its text. */
final readonly class SavedReplyRequest
{
    public function __construct(
        public string $title,
        public string $text,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['title' => $this->title, 'text' => $this->text];
    }
}
