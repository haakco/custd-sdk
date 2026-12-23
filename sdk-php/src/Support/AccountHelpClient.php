<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** AccountHelpClient opens, reads and answers the help tickets the signed-in company has with Custd. */
final class AccountHelpClient
{
    private const TICKETS = '/api/v1/account/help/tickets';

    private readonly SupportHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new SupportHttp($baseUrl, $token, $transport);
    }

    /** List the company's help tickets, one page at a time. */
    public function listTickets(?HelpTicketListQuery $query = null): ListTicketsResponse
    {
        return ListTicketsResponse::fromPayload($this->http->object('GET', self::TICKETS, $query?->toQuery() ?? []));
    }

    /** Open a help ticket. Repeating an idempotency key returns the ticket it first opened. */
    public function openTicket(OpenHelpTicketRequest $request, ?string $idempotencyKey = null): OpenTicketResponse
    {
        return OpenTicketResponse::fromPayload($this->http->object('POST', self::TICKETS, [], $request->serialise(), $idempotencyKey));
    }

    /** Read one help ticket with its messages. */
    public function getTicket(string $ticketUuid): HelpTicketDetail
    {
        return HelpTicketDetail::fromPayload($this->http->object('GET', self::ticketPath($ticketUuid)));
    }

    /** Reply to a help ticket. Repeating an idempotency key returns the reply it first added. */
    public function replyTicket(string $ticketUuid, ReplyHelpTicketRequest $request, ?string $idempotencyKey = null): HelpTicketMessage
    {
        return HelpTicketMessage::fromPayload($this->http->object('POST', self::ticketPath($ticketUuid) . '/messages', [], $request->serialise(), $idempotencyKey));
    }

    /** Mark a help ticket resolved. */
    public function resolveTicket(string $ticketUuid): PublicTicketSummary
    {
        return PublicTicketSummary::fromPayload($this->http->object('POST', self::ticketPath($ticketUuid) . '/resolve'));
    }

    /** Record the last message the signed-in user has read. */
    public function markTicketRead(string $ticketUuid, MarkHelpTicketReadRequest $request): void
    {
        $this->http->none('PUT', self::ticketPath($ticketUuid) . '/read', [], $request->serialise());
    }

    private static function ticketPath(string $ticketUuid): string
    {
        $ticket = trim($ticketUuid);
        if ($ticket === '') {
            throw new \InvalidArgumentException('custd support: ticketUuid is required');
        }

        return self::TICKETS . '/' . rawurlencode($ticket);
    }
}
