<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** A new help ticket from the signed-in company to Custd. */
final readonly class OpenHelpTicketRequest
{
    /** @param list<HelpTicketLinkInput> $links */
    public function __construct(
        public string $subject,
        public string $text,
        public array $links = [],
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'subject' => $this->subject,
            'text' => $this->text,
        ];
        if ($this->links !== []) {
            $body['links'] = array_map(static fn (HelpTicketLinkInput $item): array => $item->serialise(), $this->links);
        }

        return $body;
    }
}
