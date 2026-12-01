<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\Http;

/** The authenticated tenant user's private message archive. */
final class AppMessageClient
{
    private const ROOT = '/api/v1/app/messages';
    private const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
    private const THUMBNAIL_TYPES = ['image/jpeg', 'image/png'];
    private const ORIGINAL_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];

    private readonly AppHttp $http;

    /** @param \Closure():string $token */
    public function __construct(string $apiBaseUrl, private readonly \Closure $token, ?callable $transport = null)
    {
        $this->http = new AppHttp($apiBaseUrl, $transport);
    }

    public function session(): AppMessageSession
    {
        return AppMessageSession::fromPayload($this->object('GET', '/session'));
    }

    /** Read the signed-in archive owner's connector. */
    public function getConnector(): AppMessageConnectorStatus
    {
        return AppMessageConnectorStatus::fromPayload($this->object('GET', '/connector'));
    }

    /** Use a human tenant administrator token. The connector bearer is returned once. */
    public function enrollConnector(): AppMessageConnectorEnrollment
    {
        return AppMessageConnectorEnrollment::fromPayload($this->object('POST', '/connector/enroll'));
    }

    public function controlConnector(AppMessageConnectorControl $request): AppMessageConnectorStatus
    {
        return AppMessageConnectorStatus::fromPayload($this->object('POST', '/connector/control', $request->serialise()));
    }

    /** Verify the connector bearer and return its bound archive generation. */
    public function connectorSession(): AppMessageSession
    {
        return AppMessageSession::fromPayload($this->object('GET', '/connector/session'));
    }

    /** Use the connector bearer to report connection state and pending media. */
    public function reportConnector(AppMessageConnectorReport $request): AppMessageConnectorStatus
    {
        return AppMessageConnectorStatus::fromPayload($this->object('POST', '/connector/report', $request->serialise()));
    }

    /** Apply native edits or revocations using the connector bearer. */
    public function mutate(AppMessageMutationBatch $request): AppMessageMutationBatchResponse
    {
        return AppMessageMutationBatchResponse::fromPayload($this->object('POST', '/mutations', $request->serialise()));
    }

    public function import(AppMessageBatchRequest $request): AppMessageBatchResponse
    {
        return AppMessageBatchResponse::fromPayload($this->object('POST', '/batch', $request->serialise()));
    }

    public function search(AppMessageSearchRequest $request): AppMessageSearchResponse
    {
        return AppMessageSearchResponse::fromPayload($this->object('POST', '/search', $request->serialise()));
    }

    public function get(string $messageUuid): AppMessageReadResponse
    {
        return AppMessageReadResponse::fromPayload($this->object('GET', '/' . rawurlencode($messageUuid)));
    }

    /** Read the conversation around one archived message, oldest first. */
    public function context(AppMessageContextRequest $request): AppMessageContextResponse
    {
        $path = self::ROOT . '/' . rawurlencode($request->messageUuid) . '/context';

        return AppMessageContextResponse::fromPayload(
            $this->http->object('GET', $path, $request->query(), null, ($this->token)(), []),
        );
    }

    /** Read what the archive holds, what is missing and what is recovering. The connector bearer reads the same report. */
    public function coverage(): AppMessageCoverageReport
    {
        return AppMessageCoverageReport::fromPayload($this->object('GET', '/coverage'));
    }

    /** List the archive owner's people for the person search filter. */
    public function people(AppMessagePeopleRequest $request = new AppMessagePeopleRequest()): AppMessagePeopleResponse
    {
        return AppMessagePeopleResponse::fromPayload(
            $this->http->object('GET', self::ROOT . '/people', $request->query(), null, ($this->token)(), []),
        );
    }

    /** List the archive owner's conversations for the conversation search filter. */
    public function chats(AppMessageChatsRequest $request = new AppMessageChatsRequest()): AppMessageChatsResponse
    {
        return AppMessageChatsResponse::fromPayload(
            $this->http->object('GET', self::ROOT . '/chats', $request->query(), null, ($this->token)(), []),
        );
    }

    /** Record keyed sightings of messages from one source, as the owner or with the connector bearer. */
    public function observe(AppMessageObservationBatch $request): AppMessageObservationBatchResponse
    {
        return AppMessageObservationBatchResponse::fromPayload($this->object('POST', '/observations', $request->serialise()));
    }

    /** Record correspondent and group names seen on one source. */
    public function recordContacts(AppMessageContactBatch $request): AppMessageContactBatchResponse
    {
        return AppMessageContactBatchResponse::fromPayload($this->object('POST', '/contacts', $request->serialise()));
    }

    /** Import the owner's contact cards as people across every source. */
    public function importAddressBook(AppMessageAddressBookRequest $request): AppMessageAddressBookResponse
    {
        return AppMessageAddressBookResponse::fromPayload(
            $this->object('POST', '/people/address-book', $request->serialise()),
        );
    }

    /** Record that each address pair on one source names the same correspondent or chat. */
    public function linkAliases(AppMessageAliasBatch $request): AppMessageAliasBatchResponse
    {
        return AppMessageAliasBatchResponse::fromPayload($this->object('POST', '/aliases', $request->serialise()));
    }

    public function deleteSource(AppMessageSource $source): AppMessageDeleteSourceResponse
    {
        return AppMessageDeleteSourceResponse::fromPayload($this->object('DELETE', '/sources/' . $source->value));
    }

    public function uploadMedia(AppMessageMediaUpload $upload): AppMessageMediaMetadata
    {
        if ($upload->image === '' || strlen($upload->image) > self::MAX_MEDIA_BYTES) {
            throw new \InvalidArgumentException('custd: archive image must contain 1 byte to 10 MiB');
        }
        $headers = ['Content-Type' => 'application/octet-stream'];
        if ($upload->sourceGeneration !== null) {
            if ($upload->sourceGeneration < 1) {
                throw new \InvalidArgumentException('custd: archive source generation must be positive');
            }
            $headers['X-Custd-Source-Generation'] = (string) $upload->sourceGeneration;
        }
        $payload = $this->http->object(
            'PUT',
            self::ROOT . '/' . rawurlencode($upload->messageUuid) . '/media',
            [],
            $upload->image,
            ($this->token)(),
            $headers,
        );

        return AppMessageMediaMetadata::fromPayload($payload);
    }

    /** Read one original attachment: a JPEG, PNG or PDF, typed by the server's Content-Type. */
    public function downloadMedia(AppMessageMediaRef $reference): AppMessageMedia
    {
        return $this->download(self::mediaPath($reference), 'archive attachment', self::ORIGINAL_TYPES);
    }

    /** Read the verified thumbnail of one archive image; Custd answers not found until it exists. */
    public function downloadThumbnail(AppMessageMediaRef $reference): AppMessageMedia
    {
        return $this->download(self::mediaPath($reference) . '/thumbnail', 'archive thumbnail', self::THUMBNAIL_TYPES);
    }

    private static function mediaPath(AppMessageMediaRef $reference): string
    {
        return self::ROOT . '/' . rawurlencode($reference->messageUuid) . '/media/' . rawurlencode($reference->mediaUuid);
    }

    /** @param list<string> $types */
    private function download(string $path, string $noun, array $types): AppMessageMedia
    {
        $response = $this->http->exchange('GET', $path, [], null, ($this->token)(), []);
        $image = Http::successBody($response);
        $headers = array_change_key_case($response['headers'] ?? [], CASE_LOWER);
        $contentType = $headers['content-type'] ?? '';
        if ($image === null || $image === '' || strlen($image) > self::MAX_MEDIA_BYTES
            || !in_array($contentType, $types, true)) {
            $kinds = $types === self::ORIGINAL_TYPES ? 'JPEG, PNG or PDF' : 'JPEG or PNG';
            throw new \UnexpectedValueException("custd: {$noun} must be {$kinds} and contain 1 byte to 10 MiB");
        }

        return new AppMessageMedia($contentType, $image);
    }

    /** @param array<string, mixed>|null $body */
    private function object(string $method, string $path, ?array $body = null): \stdClass
    {
        return $this->http->object($method, self::ROOT . $path, [], $body, ($this->token)(), []);
    }
}
