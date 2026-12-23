<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One help ticket with its participants, links and public messages. */
final readonly class HelpTicketDetail
{
    /**
     * @param list<Requester> $participants
     * @param list<HelpTicketLink> $links
     * @param list<HelpTicketMessage> $messages
     */
    public function __construct(
        public PublicTicketSummary $ticket,
        public array $participants,
        public array $links,
        public array $messages,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            PublicTicketSummary::fromPayload(Fields::object($payload, 'ticket')),
            array_map(Requester::fromPayload(...), Fields::objects($payload, 'participants')),
            array_map(HelpTicketLink::fromPayload(...), Fields::objects($payload, 'links')),
            array_map(HelpTicketMessage::fromPayload(...), Fields::objects($payload, 'messages')),
        );
    }
}
