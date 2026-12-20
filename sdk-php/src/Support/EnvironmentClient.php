<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/**
 * Client-server Support Desk client scoped to a single project environment UUID.
 */
final class EnvironmentClient
{
    private readonly string $environmentUuid;

    public function __construct(
        private readonly SupportHttp $http,
        string $environmentUuid,
    ) {
        $trimmed = trim($environmentUuid);
        if ($trimmed === '') {
            throw new \InvalidArgumentException('custd support: environmentUuid is required');
        }
        $this->environmentUuid = $trimmed;
    }

    public function openTicket(OpenTicketRequest $request, string $idempotencyKey): OpenTicketResponse
    {
        return OpenTicketResponse::fromPayload($this->http->object(
            'POST',
            $this->envPath('/tickets'),
            [],
            $request->serialise(),
            $idempotencyKey,
        ));
    }

    public function listTickets(ListTicketsQuery $query): ListTicketsResponse
    {
        return ListTicketsResponse::fromPayload($this->http->object(
            'GET',
            $this->envPath('/tickets'),
            $query->toQuery(),
        ));
    }

    public function getTicket(string $ticketUuid, string $accountId, ?string $userId = null): PublicTicketDetail
    {
        return PublicTicketDetail::fromPayload($this->http->object(
            'GET',
            $this->envPath('/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid'))),
            ['accountId' => self::requireId($accountId, 'accountId'), 'userId' => $userId],
        ));
    }

    public function listMessages(string $ticketUuid, string $accountId, ?string $userId = null): ListMessagesResponse
    {
        return ListMessagesResponse::fromPayload($this->http->object(
            'GET',
            $this->envPath('/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/messages'),
            ['accountId' => self::requireId($accountId, 'accountId'), 'userId' => $userId],
        ));
    }

    public function addMessage(string $ticketUuid, AddMessageRequest $request, string $idempotencyKey): PublicMessage
    {
        return PublicMessage::fromPayload($this->http->object(
            'POST',
            $this->envPath('/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/messages'),
            [],
            $request->serialise(),
            $idempotencyKey,
        ));
    }

    public function resolveTicket(string $ticketUuid, ResolveTicketRequest $request): PublicTicketSummary
    {
        return PublicTicketSummary::fromPayload($this->http->object(
            'POST',
            $this->envPath('/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/resolve'),
            [],
            $request->serialise(),
        ));
    }

    public function markRead(string $ticketUuid, MarkReadRequest $request): void
    {
        $this->http->none(
            'PUT',
            $this->envPath('/tickets/' . rawurlencode(self::requireId($ticketUuid, 'ticketUuid')) . '/read'),
            [],
            $request->serialise(),
        );
    }

    public function uploadAttachment(string $accountId, string $filename, string $bytes): Attachment
    {
        $acc = self::requireId($accountId, 'accountId');
        $name = str_replace(['"', "\r", "\n"], '_', self::requireId($filename, 'filename'));
        $boundary = 'custd-support-' . bin2hex(random_bytes(8));
        $body = "--{$boundary}\r\n"
            . "Content-Disposition: form-data; name=\"accountId\"\r\n\r\n"
            . "{$acc}\r\n"
            . "--{$boundary}\r\n"
            . "Content-Disposition: form-data; name=\"file\"; filename=\"{$name}\"\r\n"
            . "Content-Type: application/octet-stream\r\n\r\n"
            . $bytes
            . "\r\n--{$boundary}--\r\n";

        return Attachment::fromPayload($this->http->rawObject(
            'POST',
            $this->envPath('/attachments'),
            $body,
            ['Content-Type' => "multipart/form-data; boundary={$boundary}"],
        ));
    }

    public function createAttachmentLink(string $attachmentUuid, CreateDownloadLinkRequest $request): DownloadLink
    {
        return DownloadLink::fromPayload($this->http->object(
            'POST',
            $this->envPath('/attachments/' . rawurlencode(self::requireId($attachmentUuid, 'attachmentUuid')) . '/link'),
            [],
            $request->serialise(),
        ));
    }

    public function exportAccount(string $accountId): string
    {
        return $this->http->rawBytes(
            'GET',
            $this->envPath('/accounts/' . rawurlencode(self::requireId($accountId, 'accountId')) . '/export'),
            ['Accept' => 'application/zip'],
        );
    }

    public function eraseAccount(string $accountId): ErasureSummary
    {
        return ErasureSummary::fromPayload($this->http->object(
            'DELETE',
            $this->envPath('/accounts/' . rawurlencode(self::requireId($accountId, 'accountId'))),
        ));
    }

    public function anonymiseRequester(string $requesterId): Requester
    {
        return Requester::fromPayload($this->http->object(
            'POST',
            $this->envPath('/requesters/' . rawurlencode(self::requireId($requesterId, 'requesterId')) . '/anonymise'),
        ));
    }

    private function envPath(string $suffix): string
    {
        return '/api/v1/support/environments/' . rawurlencode($this->environmentUuid) . $suffix;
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
