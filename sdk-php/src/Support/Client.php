<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/**
 * Staff and administrator Support Desk client, plus environment-scoped client factory.
 */
final class Client
{
    private readonly SupportHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new SupportHttp($baseUrl, $token, $transport);
    }

    /** Returns a client-server Support Desk client keyed to one project environment UUID. */
    public function environment(string $environmentUuid): EnvironmentClient
    {
        return new EnvironmentClient($this->http, $environmentUuid);
    }

    public function listDesks(): ListDesksResponse
    {
        return ListDesksResponse::fromPayload($this->http->object('GET', '/api/v1/support/desks'));
    }

    public function createDesk(CreateDeskRequest $request): CreateDeskResponse
    {
        return CreateDeskResponse::fromPayload($this->http->object(
            'POST',
            '/api/v1/support/desks',
            [],
            $request->serialise(),
        ));
    }

    public function listQueue(?ListQueueQuery $query = null): ListQueueResponse
    {
        return ListQueueResponse::fromPayload($this->http->object(
            'GET',
            '/api/v1/support/queue',
            $query !== null ? $query->toQuery() : [],
        ));
    }

    public function getDeskSettings(string $deskUuid): DeskSettings
    {
        return DeskSettings::fromPayload($this->http->object('GET', self::deskPath($deskUuid) . '/settings'));
    }

    public function updateDeskSettings(string $deskUuid, UpdateDeskSettingsRequest $request): DeskSettings
    {
        return DeskSettings::fromPayload($this->http->object(
            'PUT',
            self::deskPath($deskUuid) . '/settings',
            [],
            $request->serialise(),
        ));
    }

    public function getDeskStatus(string $deskUuid): DeskStatus
    {
        return DeskStatus::fromPayload($this->http->object('GET', self::deskPath($deskUuid) . '/status'));
    }

    public function listMailboxes(string $deskUuid): ListMailboxesResponse
    {
        return ListMailboxesResponse::fromPayload($this->http->object('GET', self::deskPath($deskUuid) . '/mailboxes'));
    }

    public function createMailbox(string $deskUuid, CreateMailboxRequest $request): Mailbox
    {
        return Mailbox::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/mailboxes',
            [],
            $request->serialise(),
        ));
    }

    public function updateMailbox(string $deskUuid, string $mailboxUuid, UpdateMailboxRequest $request): Mailbox
    {
        return Mailbox::fromPayload($this->http->object(
            'PATCH',
            self::deskPath($deskUuid) . '/mailboxes/' . rawurlencode(self::requireId($mailboxUuid, 'mailboxUuid')),
            [],
            $request->serialise(),
        ));
    }

    public function openStaffTicket(string $deskUuid, OpenStaffTicketRequest $request, string $idempotencyKey): OpenTicketResponse
    {
        return OpenTicketResponse::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/staff/tickets',
            [],
            $request->serialise(),
            $idempotencyKey,
        ));
    }

    public function getStaffTicket(string $deskUuid, string $ticketUuid): StaffTicketDetail
    {
        return StaffTicketDetail::fromPayload($this->http->object(
            'GET',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')),
        ));
    }

    public function replyStaffTicket(
        string $deskUuid,
        string $ticketUuid,
        ReplyStaffTicketRequest $request,
        string $idempotencyKey,
    ): StaffMessage {
        return StaffMessage::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/replies',
            [],
            $request->serialise(),
            $idempotencyKey,
        ));
    }

    public function addStaffNote(
        string $deskUuid,
        string $ticketUuid,
        AddStaffNoteRequest $request,
        string $idempotencyKey,
    ): StaffMessage {
        return StaffMessage::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/notes',
            [],
            $request->serialise(),
            $idempotencyKey,
        ));
    }

    public function assignTicket(string $deskUuid, string $ticketUuid, AssignTicketRequest $request): StaffTicket
    {
        return StaffTicket::fromPayload($this->http->object(
            'PUT',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/assignee',
            [],
            $request->serialise(),
        ));
    }

    public function resolveStaffTicket(string $deskUuid, string $ticketUuid): StaffTicket
    {
        return StaffTicket::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/resolve',
        ));
    }

    public function saveDraft(string $deskUuid, string $ticketUuid, SaveDraftRequest $request): StaffDraft
    {
        return StaffDraft::fromPayload($this->http->object(
            'PUT',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/draft',
            [],
            $request->serialise(),
        ));
    }

    public function deleteDraft(string $deskUuid, string $ticketUuid, ?string $kind = null): void
    {
        $this->http->none(
            'DELETE',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/draft',
            ['kind' => $kind],
        );
    }

    public function retryDelivery(string $deskUuid, string $deliveryUuid): Delivery
    {
        return Delivery::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/staff/deliveries/' . rawurlencode(self::requireId($deliveryUuid, 'deliveryUuid')) . '/retry',
        ));
    }

    public function createExport(string $deskUuid): SupportExport
    {
        return SupportExport::fromPayload($this->http->object('POST', self::deskPath($deskUuid) . '/exports'));
    }

    public function getExport(string $deskUuid, string $exportUuid): SupportExport
    {
        return SupportExport::fromPayload($this->http->object(
            'GET',
            self::deskPath($deskUuid) . '/exports/' . rawurlencode(self::requireId($exportUuid, 'exportUuid')),
        ));
    }

    private static function deskPath(string $deskUuid): string
    {
        return '/api/v1/support/desks/' . rawurlencode(self::requireId($deskUuid, 'deskUuid'));
    }

    private static function requireId(string $value, string $label): string
    {
        $trimmed = trim($value);
        if ($trimmed === '') {
            throw new \InvalidArgumentException("custd support: {$label} is required");
        }

        return $trimmed;
    }
}
