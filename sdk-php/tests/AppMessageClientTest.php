<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\App\AppMessageChatsRequest;
use HaakCo\Custd\App\AppMessageClient;
use HaakCo\Custd\App\AppMessageMediaRef;
use HaakCo\Custd\App\AppMessagePeopleRequest;
use HaakCo\Custd\App\AppMessageSearchRequest;
use PHPUnit\Framework\TestCase;

final class AppMessageClientTest extends TestCase
{
    private const MESSAGE = '0195f0a0-0000-4000-8000-000000000001';
    private const MEDIA = '0195f0a0-0000-4000-8000-000000000002';

    public function test_original_download_accepts_pdf_but_thumbnail_does_not(): void
    {
        $client = self::client('application/pdf', '%PDF-1.7');
        $reference = new AppMessageMediaRef(self::MESSAGE, self::MEDIA);

        $original = $client->downloadMedia($reference);
        self::assertSame('application/pdf', $original->contentType);
        self::assertSame('%PDF-1.7', $original->image);

        $this->expectExceptionMessage('custd: archive thumbnail must be JPEG or PNG');
        $client->downloadThumbnail($reference);
    }

    public function test_people_limit_is_refused_before_sending(): void
    {
        $this->expectExceptionMessage('custd: archive people limit must be 1 to 50');
        new AppMessagePeopleRequest('ann', 51);
    }

    public function test_chats_limit_is_refused_before_sending(): void
    {
        $this->expectExceptionMessage('custd: archive chats limit must be 1 to 50');
        new AppMessageChatsRequest('fam', 0);
    }

    public function test_search_sends_person_and_conversation_and_decodes_author_and_conversation(): void
    {
        $sent = [];
        $body = '{"messages":[{"messageUuid":"m","source":"whatsapp","externalId":"e","threadId":"t","sender":"s",'
            . '"participants":[],"timestamp":"2026-11-20T06:00:00Z","direction":"incoming","text":"hi",'
            . '"author":{"actorUuid":"a","personUuid":"p","displayName":"Ann","self":false},'
            . '"conversation":{"conversationUuid":"c","displayName":"Family"}}]}';
        $transport = static function (string $method, string $url, mixed $payload) use (&$sent, $body): array {
            $sent[] = $payload;

            return ['status' => 200, 'body' => $body, 'headers' => []];
        };
        $client = new AppMessageClient('https://custd.example', static fn (): string => 'token', $transport);

        $message = $client->search(new AppMessageSearchRequest(personUuid: 'p', conversationUuid: 'c'))->messages[0];

        self::assertSame(['personUuid' => 'p', 'conversationUuid' => 'c'], $sent[0]);
        self::assertSame('Ann', $message->author?->displayName);
        self::assertSame('Family', $message->conversation?->displayName);
    }

    private static function client(string $contentType, string $body): AppMessageClient
    {
        $transport = static fn (): array => ['status' => 200, 'body' => $body, 'headers' => ['Content-Type' => $contentType]];

        return new AppMessageClient('https://custd.example', static fn (): string => 'token', $transport);
    }
}
