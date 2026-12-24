<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Admin\StreamedDownload;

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

    /** Lists who can get emails about new and unassigned tickets, and whether each person does. */
    public function listTicketEmailStaff(): TicketEmailStaff
    {
        return TicketEmailStaff::fromPayload($this->http->object('GET', '/api/v1/support/ticket-emails/staff'));
    }

    /** Turns emails about new and unassigned tickets on or off for one person. */
    public function setTicketEmailStaff(string $userUuid, bool $enabled): TicketEmailStaff
    {
        return TicketEmailStaff::fromPayload($this->http->object(
            'PUT',
            '/api/v1/support/ticket-emails/staff/' . rawurlencode(self::requireId($userUuid, 'userUuid')),
            [],
            ['enabled' => $enabled],
        ));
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

    /** Opens a resolved ticket again, such as one resolved by mistake. */
    public function reopenStaffTicket(string $deskUuid, string $ticketUuid): StaffTicket
    {
        return StaffTicket::fromPayload($this->http->object('POST', self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/reopen'));
    }

    /** Sends a public reply after a few seconds. Until then cancelScheduledReply takes it back. */
    public function scheduleStaffReply(
        string $deskUuid,
        string $ticketUuid,
        ScheduleStaffReplyRequest $request,
        string $idempotencyKey,
    ): ScheduledReply {
        return ScheduledReply::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/scheduled-replies',
            [],
            $request->serialise(),
            $idempotencyKey,
        ));
    }

    /** Takes back a reply that has not been sent and returns its words. */
    public function cancelScheduledReply(string $deskUuid, string $ticketUuid, string $scheduledReplyUuid): ScheduledReply
    {
        return ScheduledReply::fromPayload($this->http->object(
            'DELETE',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/scheduled-replies/'
                . rawurlencode(self::requireId($scheduledReplyUuid, 'scheduledReplyUuid')),
        ));
    }

    /** Everyone in the company a ticket can be assigned to. */
    public function listStaff(): ListStaffResponse
    {
        return ListStaffResponse::fromPayload($this->http->object('GET', '/api/v1/support/staff'));
    }

    public function getQueueSummary(): QueueSummary
    {
        return QueueSummary::fromPayload($this->http->object('GET', '/api/v1/support/queue/summary'));
    }

    /** A short-lived grant to watch the company's tickets for changes. */
    public function createQueueLiveGrant(): QueueLiveGrant
    {
        return QueueLiveGrant::fromPayload($this->http->object('POST', '/api/v1/support/queue/live-grant'));
    }

    public function listTags(string $deskUuid): ListTagsResponse
    {
        return ListTagsResponse::fromPayload($this->http->object('GET', self::deskPath($deskUuid) . '/tags'));
    }

    /** Renames a tag on every ticket that has it. */
    public function renameTag(string $deskUuid, string $tagUuid, RenameTagRequest $request): DeskTag
    {
        return DeskTag::fromPayload($this->http->object('PATCH', self::tagPath($deskUuid, $tagUuid), [], $request->serialise()));
    }

    /** Takes a tag off every ticket and removes it. */
    public function deleteTag(string $deskUuid, string $tagUuid): void
    {
        $this->http->none('DELETE', self::tagPath($deskUuid, $tagUuid));
    }

    public function changeTicketTags(string $deskUuid, string $ticketUuid, ChangeTicketTagsRequest $request): TicketTagsResponse
    {
        return TicketTagsResponse::fromPayload($this->http->object('POST', self::ticketPath($deskUuid, $ticketUuid) . '/tags', [], $request->serialise()));
    }

    public function listSavedReplies(string $deskUuid): ListSavedRepliesResponse
    {
        return ListSavedRepliesResponse::fromPayload($this->http->object('GET', self::deskPath($deskUuid) . '/saved-replies'));
    }

    public function createSavedReply(string $deskUuid, SavedReplyRequest $request): SavedReply
    {
        return SavedReply::fromPayload($this->http->object('POST', self::deskPath($deskUuid) . '/saved-replies', [], $request->serialise()));
    }

    public function updateSavedReply(string $deskUuid, string $savedReplyUuid, SavedReplyRequest $request): SavedReply
    {
        return SavedReply::fromPayload($this->http->object('PATCH', self::savedReplyPath($deskUuid, $savedReplyUuid), [], $request->serialise()));
    }

    /** Removes a saved reply. Messages sent with it stay. */
    public function deleteSavedReply(string $deskUuid, string $savedReplyUuid): void
    {
        $this->http->none('DELETE', self::savedReplyPath($deskUuid, $savedReplyUuid));
    }

    /** Marks a ticket urgent or normal. The customer is not told. */
    public function setTicketPriority(string $deskUuid, string $ticketUuid, SetTicketPriorityRequest $request): StaffTicket
    {
        return StaffTicket::fromPayload($this->http->object('PUT', self::ticketPath($deskUuid, $ticketUuid) . '/priority', [], $request->serialise()));
    }

    /** Takes a waiting ticket out of sight until a time, or until the customer writes. */
    public function snoozeTicket(string $deskUuid, string $ticketUuid, SnoozeTicketRequest $request): StaffTicket
    {
        return StaffTicket::fromPayload($this->http->object('PUT', self::ticketPath($deskUuid, $ticketUuid) . '/snooze', [], $request->serialise()));
    }

    /** Brings a snoozed ticket back now. */
    public function wakeTicket(string $deskUuid, string $ticketUuid): StaffTicket
    {
        return StaffTicket::fromPayload($this->http->object('DELETE', self::ticketPath($deskUuid, $ticketUuid) . '/snooze'));
    }

    /** Resolves this ticket and sends everything that arrives for it later to the ticket that is kept. */
    public function mergeTicket(string $deskUuid, string $ticketUuid, MergeTicketRequest $request): StaffTicket
    {
        return StaffTicket::fromPayload($this->http->object('POST', self::ticketPath($deskUuid, $ticketUuid) . '/merge', [], $request->serialise()));
    }

    /** Undoes a merge. Messages that already reached the kept ticket stay there. */
    public function unmergeTicket(string $deskUuid, string $ticketUuid): StaffTicket
    {
        return StaffTicket::fromPayload($this->http->object('POST', self::ticketPath($deskUuid, $ticketUuid) . '/unmerge'));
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
        return SupportExport::fromPayload($this->http->object('GET', self::exportPath($deskUuid, $exportUuid)));
    }

    /**
     * Stream the zip archive of a ready desk export into `$sink` as it arrives. After an exception the
     * sink may hold part of the archive, which the caller discards.
     *
     * @param resource $sink A writable stream, such as an opened file.
     */
    public function downloadExport(string $deskUuid, string $exportUuid, mixed $sink): StreamedDownload
    {
        return $this->http->download(self::exportPath($deskUuid, $exportUuid) . '?download=true', $sink);
    }

    private static function exportPath(string $deskUuid, string $exportUuid): string
    {
        return self::deskPath($deskUuid) . '/exports/' . rawurlencode(self::requireId($exportUuid, 'exportUuid'));
    }

    public function listEnvironments(string $deskUuid): ListEnvironmentsResponse
    {
        return ListEnvironmentsResponse::fromPayload($this->http->object(
            'GET',
            self::deskPath($deskUuid) . '/environments',
        ));
    }

    public function connectEnvironment(
        string $deskUuid,
        string $environmentUuid,
        ?ConnectEnvironmentRequest $request = null,
    ): DeskEnvironment {
        return DeskEnvironment::fromPayload($this->http->object(
            'PUT',
            self::deskPath($deskUuid) . '/environments/' . rawurlencode(self::requireId($environmentUuid, 'environmentUuid')),
            [],
            ($request ?? new ConnectEnvironmentRequest())->serialise(),
        ));
    }

    public function disconnectEnvironment(string $deskUuid, string $environmentUuid): void
    {
        $this->http->none(
            'DELETE',
            self::deskPath($deskUuid) . '/environments/' . rawurlencode(self::requireId($environmentUuid, 'environmentUuid')),
        );
    }

    public function addMailboxSource(
        string $deskUuid,
        string $mailboxUuid,
        ?AddMailboxSourceRequest $request = null,
    ): MailboxSource {
        return MailboxSource::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/mailboxes/' . rawurlencode(self::requireId($mailboxUuid, 'mailboxUuid')) . '/sources',
            [],
            ($request ?? new AddMailboxSourceRequest())->serialise(),
        ));
    }

    public function deleteMailboxSource(string $deskUuid, string $sourceUuid): void
    {
        $this->http->none(
            'DELETE',
            self::deskPath($deskUuid) . '/sources/' . rawurlencode(self::requireId($sourceUuid, 'sourceUuid')),
        );
    }

    public function testMailboxSource(
        string $deskUuid,
        string $sourceUuid,
        SendSourceTestRequest $request,
    ): SourceTestResponse {
        return SourceTestResponse::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/sources/' . rawurlencode(self::requireId($sourceUuid, 'sourceUuid')) . '/test',
            [],
            $request->serialise(),
        ));
    }

    public function openHeldMailboxMail(string $deskUuid, string $sourceUuid): OpenHeldMailResponse
    {
        return OpenHeldMailResponse::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/sources/' . rawurlencode(self::requireId($sourceUuid, 'sourceUuid')) . '/open-held',
        ));
    }

    public function addStaffTicketLink(
        string $deskUuid,
        string $ticketUuid,
        CreateTicketLinkRequest $request,
    ): TicketLink {
        return TicketLink::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/links',
            [],
            $request->serialise(),
        ));
    }

    public function deleteStaffTicketLink(string $deskUuid, string $ticketUuid, string $linkUuid): void
    {
        $this->http->none(
            'DELETE',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/links/' . rawurlencode(self::requireId($linkUuid, 'linkUuid')),
        );
    }

    public function moveTicketMailbox(
        string $deskUuid,
        string $ticketUuid,
        MoveTicketMailboxRequest $request,
    ): StaffTicket {
        return StaffTicket::fromPayload($this->http->object(
            'PUT',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/mailbox',
            [],
            $request->serialise(),
        ));
    }

    public function linkTicketAccount(
        string $deskUuid,
        string $ticketUuid,
        LinkTicketAccountRequest $request,
    ): StaffTicket {
        return StaffTicket::fromPayload($this->http->object(
            'PUT',
            self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/account',
            [],
            $request->serialise(),
        ));
    }

    public function uploadStaffAttachment(string $deskUuid, string $filename, string $bytes): Attachment
    {
        $name = str_replace(['"', "\r", "\n"], '_', self::requireId($filename, 'filename'));
        $boundary = 'custd-support-' . bin2hex(random_bytes(8));
        $body = "--{$boundary}\r\n"
            . "Content-Disposition: form-data; name=\"file\"; filename=\"{$name}\"\r\n"
            . "Content-Type: application/octet-stream\r\n\r\n"
            . $bytes
            . "\r\n--{$boundary}--\r\n";

        return Attachment::fromPayload($this->http->rawObject(
            'POST',
            self::deskPath($deskUuid) . '/staff/attachments',
            $body,
            ['Content-Type' => "multipart/form-data; boundary={$boundary}"],
        ));
    }

    public function createStaffAttachmentLink(
        string $deskUuid,
        string $attachmentUuid,
        ?CreateDownloadLinkRequest $request = null,
    ): DownloadLink {
        return DownloadLink::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/staff/attachments/' . rawurlencode(self::requireId($attachmentUuid, 'attachmentUuid')) . '/link',
            [],
            ($request ?? new CreateDownloadLinkRequest())->serialise(),
        ));
    }

    public function downloadAttachmentByToken(string $token): string
    {
        return $this->http->rawBytes(
            'GET',
            '/api/v1/support/downloads/' . rawurlencode(self::requireId($token, 'token')),
        );
    }

    public function searchRequesters(string $deskUuid, ?string $email = null): ListRequestersResponse
    {
        return ListRequestersResponse::fromPayload($this->http->object(
            'GET',
            self::deskPath($deskUuid) . '/staff/requesters',
            ['email' => $email],
        ));
    }

    public function anonymiseStaffRequester(string $deskUuid, string $requesterUuid): Requester
    {
        return Requester::fromPayload($this->http->object(
            'POST',
            self::deskPath($deskUuid) . '/staff/requesters/' . rawurlencode(self::requireId($requesterUuid, 'requesterUuid')) . '/anonymise',
        ));
    }

    public function eraseStaffAccount(string $deskUuid, string $accountUuid): ErasureSummary
    {
        return ErasureSummary::fromPayload($this->http->object(
            'DELETE',
            self::deskPath($deskUuid) . '/staff/accounts/' . rawurlencode(self::requireId($accountUuid, 'accountUuid')),
        ));
    }

    private static function ticketPath(string $deskUuid, string $ticketUuid): string
    {
        return self::deskPath($deskUuid) . '/staff/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid'));
    }

    private static function tagPath(string $deskUuid, string $tagUuid): string
    {
        return self::deskPath($deskUuid) . '/tags/' . rawurlencode(self::requireId($tagUuid, 'tagUuid'));
    }

    private static function savedReplyPath(string $deskUuid, string $savedReplyUuid): string
    {
        return self::deskPath($deskUuid) . '/saved-replies/' . rawurlencode(self::requireId($savedReplyUuid, 'savedReplyUuid'));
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
