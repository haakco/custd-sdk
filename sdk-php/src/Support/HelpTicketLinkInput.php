<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** An https reference attached to a new help ticket. */
final readonly class HelpTicketLinkInput
{
    public function __construct(
        public string $kind,
        public string $id,
        public string $url,
        public ?string $label = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'kind' => $this->kind,
            'id' => $this->id,
            'url' => $this->url,
        ];
        if ($this->label !== null) {
            $body['label'] = $this->label;
        }

        return $body;
    }
}
