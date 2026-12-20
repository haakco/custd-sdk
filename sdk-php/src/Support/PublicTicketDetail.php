<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Public detail view of one ticket with participants and public links (never includes internal notes). */
final readonly class PublicTicketDetail
{
    /**
     * @param list<Requester> $participants
     * @param list<TicketLink> $links
     */
    public function __construct(
        public PublicTicketSummary $ticket,
        public array $participants,
        public array $links,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            PublicTicketSummary::fromPayload(Fields::object($payload, 'ticket')),
            array_map(Requester::fromPayload(...), Fields::objects($payload, 'participants')),
            array_map(TicketLink::fromPayload(...), Fields::objects($payload, 'links')),
        );
    }
}
