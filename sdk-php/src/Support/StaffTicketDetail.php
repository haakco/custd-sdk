<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Full staff detail view of a ticket including notes, history, deliveries, and drafts. */
final readonly class StaffTicketDetail
{
    /**
     * @param list<Requester> $participants
     * @param list<StaffMessage> $messages
     * @param list<StaffTicketEvent> $events
     * @param list<TicketLink> $links
     * @param list<StaffDraft> $drafts
     * @param list<ActiveWriter> $activeWriters
     * @param list<Delivery> $deliveries
     * @param list<Attachment> $attachments
     * @param list<TicketViewer> $viewers
     * @param list<TicketRef> $mergedFrom Tickets merged into this one.
     */
    public function __construct(
        public StaffTicket $ticket,
        public array $participants,
        public array $messages,
        public array $events,
        public array $links,
        public array $drafts,
        public array $activeWriters,
        public array $deliveries,
        public array $attachments,
        public int $unreadCount,
        public array $viewers = [],
        public ?ReplyRules $replyRules = null,
        public array $mergedFrom = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            StaffTicket::fromPayload(Fields::object($payload, 'ticket')),
            array_map(Requester::fromPayload(...), Fields::objects($payload, 'participants')),
            array_map(StaffMessage::fromPayload(...), Fields::objects($payload, 'messages')),
            array_map(StaffTicketEvent::fromPayload(...), Fields::objects($payload, 'events')),
            array_map(TicketLink::fromPayload(...), Fields::objects($payload, 'links')),
            array_map(StaffDraft::fromPayload(...), Fields::objects($payload, 'drafts')),
            array_map(ActiveWriter::fromPayload(...), Fields::objects($payload, 'activeWriters')),
            array_map(Delivery::fromPayload(...), Fields::objects($payload, 'deliveries')),
            array_map(Attachment::fromPayload(...), Fields::objects($payload, 'attachments')),
            Fields::integer($payload, 'unreadCount'),
            array_map(TicketViewer::fromPayload(...), Fields::optionalObjects($payload, 'viewers') ?? []),
            isset($payload->replyRules) ? ReplyRules::fromPayload(Fields::object($payload, 'replyRules')) : null,
            array_map(TicketRef::fromPayload(...), Fields::optionalObjects($payload, 'mergedFrom') ?? []),
        );
    }
}
