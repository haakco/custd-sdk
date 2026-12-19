<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\App\CreateEnvironmentServerCredentialRequest;
use HaakCo\Custd\Admin\App\UpdateEnvironmentServerCredentialRequest;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Support\AccountRef;
use HaakCo\Custd\Support\ActorUser;
use HaakCo\Custd\Support\AddMessageRequest;
use HaakCo\Custd\Support\AddStaffNoteRequest;
use HaakCo\Custd\Support\AssignTicketRequest;
use HaakCo\Custd\Support\CreateDeskRequest;
use HaakCo\Custd\Support\CreateDownloadLinkRequest;
use HaakCo\Custd\Support\CreateMailboxRequest;
use HaakCo\Custd\Support\EnvironmentNoticeStaff;
use HaakCo\Custd\Support\ListQueueQuery;
use HaakCo\Custd\Support\ListTicketsQuery;
use HaakCo\Custd\Support\MarkReadRequest;
use HaakCo\Custd\Support\OpenStaffTicketRequest;
use HaakCo\Custd\Support\OpenTicketRequest;
use HaakCo\Custd\Support\ReplyStaffTicketRequest;
use HaakCo\Custd\Support\ResolveTicketRequest;
use HaakCo\Custd\Support\SaveDraftRequest;
use HaakCo\Custd\Support\SupportActor;
use HaakCo\Custd\Support\SupportException;
use HaakCo\Custd\Support\TicketLink;
use HaakCo\Custd\Support\UpdateDeskSettingsRequest;
use HaakCo\Custd\Support\UpdateMailboxRequest;
use PHPUnit\Framework\TestCase;

final class SupportClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    public function testClientServerOperations(): void
    {
        $fixture = self::loadFixture();
        $ids = $fixture['ids'];
        $zipBytes = "PK\x03\x04support-export";

        $queue = [
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['openTicketResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['listTicketsResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['ticketDetailResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['listMessagesResponse'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['addMessageResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['resolveTicketResponse'])],
            ['status' => 204, 'headers' => [], 'body' => ''],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['uploadAttachmentResponse'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['downloadLinkResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/zip'], 'body' => $zipBytes],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['eraseAccountResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['anonymiseRequesterResponse'])],
        ];
        /** @var list<array{method: string, url: string, body: mixed, headers: array<string, string>}> $calls */
        $calls = [];
        $transport = static function (string $method, string $url, mixed $body, string $token, array $headers) use (&$queue, &$calls): array {
            $calls[] = ['method' => $method, 'url' => $url, 'body' => $body, 'headers' => $headers];

            return array_shift($queue);
        };

        $client = new CustdClient(self::BASE, 'support-token', ['admin_http_client' => $transport]);
        $env = $client->support()->environment($ids['environmentUuid']);

        $opened = $env->openTicket(
            new OpenTicketRequest(
                new AccountRef('acme-42', 'Acme Ltd'),
                new ActorUser('u-981', 'Sam Lee', 'sam@example.com', true),
                'Backups stopped',
                'The last backup was on Monday.',
                null,
                [new TicketLink('environment', 'env-7', 'https://example.com/env-7', 'acme-prod')],
                [$ids['attachmentUuid']],
            ),
            'idem-open-1',
        );
        self::assertSame($ids['ticketUuid'], $opened->ticketUuid);
        self::assertSame(1042, $opened->number);

        $listed = $env->listTickets(new ListTicketsQuery($ids['accountId'], $ids['requesterId'], 'waiting_on_support', 25, 'c1'));
        self::assertCount(1, $listed->items);
        self::assertSame('eyJvIjoxfQ', $listed->nextCursor);

        $detail = $env->getTicket($ids['ticketUuid'], $ids['accountId'], $ids['requesterId']);
        self::assertCount(1, $detail->participants);
        self::assertCount(1, $detail->links);

        $messages = $env->listMessages($ids['ticketUuid'], $ids['accountId']);
        self::assertCount(1, $messages->items);
        self::assertSame($ids['messageUuid'], $messages->items[0]->messageUuid);

        $added = $env->addMessage(
            $ids['ticketUuid'],
            new AddMessageRequest(
                $ids['accountId'],
                new ActorUser('u-981', 'Sam Lee', 'sam@example.com', true),
                'Any update on the backup job?',
            ),
            'idem-msg-1',
        );
        self::assertSame(2, $added->sequence);

        $resolved = $env->resolveTicket(
            $ids['ticketUuid'],
            new ResolveTicketRequest($ids['accountId'], new ActorUser('u-981', 'Sam Lee', 'sam@example.com', true)),
        );
        self::assertSame('resolved', $resolved->statusSlug);

        $env->markRead($ids['ticketUuid'], new MarkReadRequest($ids['accountId'], 'u-981', 2));

        $att = $env->uploadAttachment($ids['accountId'], 'screenshot.png', 'png-bytes');
        self::assertSame($ids['attachmentUuid'], $att->attachmentUuid);

        $link = $env->createAttachmentLink($ids['attachmentUuid'], new CreateDownloadLinkRequest($ids['accountId'], 'attachment', 300));
        self::assertStringContainsString('tok-123', $link->url);

        $exported = $env->exportAccount($ids['accountId']);
        self::assertSame($zipBytes, $exported);

        $erased = $env->eraseAccount($ids['accountId']);
        self::assertSame(1, $erased->erasedTickets);

        $anon = $env->anonymiseRequester($ids['requesterId']);
        self::assertSame('Deleted user', $anon->name);

        self::assertSame('idem-open-1', $calls[0]['headers']['Idempotency-Key'] ?? null);
        self::assertSame('idem-msg-1', $calls[4]['headers']['Idempotency-Key'] ?? null);
        self::assertStringContainsString('multipart/form-data; boundary=', $calls[7]['headers']['Content-Type'] ?? '');
        self::assertIsString($calls[7]['body']);
        self::assertStringContainsString('name="accountId"', $calls[7]['body']);
        self::assertStringContainsString('filename="screenshot.png"', $calls[7]['body']);
    }

    public function testStaffOperationsAndEnvironmentServerCredentials(): void
    {
        $fixture = self::loadFixture();
        $ids = $fixture['ids'];
        $staff = $fixture['staff'];
        $envCreds = $fixture['environmentServerCredentials'];

        $queue = [
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['listDesksResponse'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['createDeskResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['listQueueResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['deskSettingsResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['deskSettingsResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['deskStatusResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['listMailboxesResponse'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['mailbox'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['mailbox'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['openTicketResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['staffTicketDetailResponse'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['staffReplyMessage'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['staffNoteMessage'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['staffTicket'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['staffTicket'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['staffDraft'])],
            ['status' => 204, 'headers' => [], 'body' => ''],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['retryDeliveryResponse'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['exportResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['exportResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($envCreds['listResponse'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($envCreds['createResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($envCreds['updateResponse'])],
            ['status' => 204, 'headers' => [], 'body' => ''],
        ];
        $transport = static function () use (&$queue): array {
            return array_shift($queue);
        };

        $client = new CustdClient(self::BASE, 'staff-token', ['admin_http_client' => $transport]);
        $support = $client->support();

        self::assertCount(1, $support->listDesks()->items);
        self::assertSame($ids['deskUuid'], $support->createDesk(new CreateDeskRequest('Support', true, 1095, 14, 7, 24, 'General', 'Acme Support'))->desk->deskUuid);
        self::assertCount(1, $support->listQueue(new ListQueueQuery(view: 'waiting', query: 'backups'))->items);
        self::assertCount(1, $support->getDeskSettings($ids['deskUuid'])->environmentNoticeStaff);
        self::assertSame(
            $ids['deskUuid'],
            $support->updateDeskSettings(
                $ids['deskUuid'],
                new UpdateDeskSettingsRequest(
                    enabled: true,
                    reminderHours: 12,
                    environmentNoticeStaff: [new EnvironmentNoticeStaff($ids['environmentUuid'], [$ids['staffUserUuid']])],
                ),
            )->desk->deskUuid,
        );
        self::assertSame(1, $support->getDeskStatus($ids['deskUuid'])->failedDeliveryCount);
        self::assertCount(1, $support->listMailboxes($ids['deskUuid'])->items);
        self::assertSame($ids['mailboxUuid'], $support->createMailbox($ids['deskUuid'], new CreateMailboxRequest('Billing', 'Acme Billing', 'billing.example.com', 'all_repliers'))->mailboxUuid);
        self::assertSame($ids['mailboxUuid'], $support->updateMailbox($ids['deskUuid'], $ids['mailboxUuid'], new UpdateMailboxRequest(name: 'General Support', senderName: 'Acme Support Team'))->mailboxUuid);
        self::assertSame(
            $ids['ticketUuid'],
            $support->openStaffTicket(
                $ids['deskUuid'],
                new OpenStaffTicketRequest(
                    'Backups stopped',
                    'Opened on behalf of customer.',
                    false,
                    $ids['environmentUuid'],
                    $ids['mailboxUuid'],
                    new AccountRef('acme-42', 'Acme Ltd'),
                    new ActorUser('u-981', 'Sam Lee', 'sam@example.com', true),
                ),
                'idem-staff-open',
            )->ticketUuid,
        );
        self::assertCount(2, $support->getStaffTicket($ids['deskUuid'], $ids['ticketUuid'])->messages);
        self::assertSame(
            'public',
            $support->replyStaffTicket(
                $ids['deskUuid'],
                $ids['ticketUuid'],
                new ReplyStaffTicketRequest('Checking your backup schedule now.', [], false, 1),
                'idem-staff-reply',
            )->kindSlug,
        );
        self::assertSame(
            'note',
            $support->addStaffNote(
                $ids['deskUuid'],
                $ids['ticketUuid'],
                new AddStaffNoteRequest('Only your team can see this internal note.'),
                'idem-staff-note',
            )->kindSlug,
        );
        self::assertSame($ids['ticketUuid'], $support->assignTicket($ids['deskUuid'], $ids['ticketUuid'], new AssignTicketRequest($ids['staffUserUuid'], 'Priya Patel'))->ticketUuid);
        self::assertSame($ids['ticketUuid'], $support->resolveStaffTicket($ids['deskUuid'], $ids['ticketUuid'])->ticketUuid);
        self::assertSame('public', $support->saveDraft($ids['deskUuid'], $ids['ticketUuid'], new SaveDraftRequest('public', 'Draft reply text.', 'staff'))->kindSlug);
        $support->deleteDraft($ids['deskUuid'], $ids['ticketUuid'], 'note');
        self::assertSame($ids['deliveryUuid'], $support->retryDelivery($ids['deskUuid'], $ids['deliveryUuid'])->deliveryUuid);
        self::assertSame($ids['exportUuid'], $support->createExport($ids['deskUuid'])->exportUuid);
        self::assertSame('ready', $support->getExport($ids['deskUuid'], $ids['exportUuid'])->status);

        // Environment server credentials (P0d)
        $apps = $client->adminApps();
        self::assertCount(1, $apps->listEnvironmentServerCredentials($ids['environmentUuid'])->credentials);
        $created = $apps->createEnvironmentServerCredential($ids['environmentUuid'], new CreateEnvironmentServerCredentialRequest(['support'], true));
        self::assertSame('sec-once-only', $created->clientSecret);
        $updated = $apps->updateEnvironmentServerCredential($ids['environmentUuid'], $ids['clientId'], new UpdateEnvironmentServerCredentialRequest(['support', 'files'], false));
        self::assertSame(['support', 'files'], $updated->services);
        $apps->deleteEnvironmentServerCredential($ids['environmentUuid'], $ids['clientId']);
    }

    public function testErrorsAndSignInTokenHelper(): void
    {
        $fixture = self::loadFixture();
        $ids = $fixture['ids'];

        foreach ($fixture['errors'] as $name => $tc) {
            $headers = ['content-type' => 'application/problem+json'];
            if (isset($tc['retryAfterSeconds'])) {
                $headers['retry-after'] = (string) $tc['retryAfterSeconds'];
            }
            $transport = static fn (): array => [
                'status' => $tc['status'],
                'headers' => $headers,
                'body' => self::encode($tc['body']),
            ];
            $client = new CustdClient(self::BASE, 'tok', ['admin_http_client' => $transport]);

            $caught = null;
            try {
                $client->support()->environment($ids['environmentUuid'])->openTicket(
                    new OpenTicketRequest(
                        new AccountRef('acme-42', 'Acme Ltd'),
                        new ActorUser('u-981', 'Sam Lee', 'sam@example.com', true),
                        'Subject',
                        'Text',
                    ),
                    'idem-' . $name,
                );
            } catch (SupportException $e) {
                $caught = $e;
            }
            self::assertInstanceOf(SupportException::class, $caught, "Expected SupportException for {$name}");
            self::assertSame($tc['expectedCode'], $caught->problemCode);
            self::assertSame($tc['expectedUnavailable'], $caught->unavailable);
            if (isset($tc['retryAfterSeconds'])) {
                self::assertSame($tc['retryAfterSeconds'], $caught->retryAfterSeconds);
            }
            if ($tc['expectedCode'] === 'ticket_changed') {
                self::assertSame(3, $caught->currentLastSequence);
                self::assertCount(1, $caught->newerMessages);
            }
        }

        // Transport error -> unavailable=true
        $broken = new CustdClient(self::BASE, 'tok', [
            'admin_http_client' => static function (): array {
                throw new \RuntimeException('connection refused');
            },
        ]);
        try {
            $broken->support()->environment($ids['environmentUuid'])->listTickets(new ListTicketsQuery($ids['accountId']));
            self::fail('Expected SupportException on transport error');
        } catch (SupportException $e) {
            self::assertTrue($e->unavailable);
        }

        // Sign-in token helper (S4 proof)
        $tokens = $fixture['signInTokens'];
        $valid = SupportActor::fromSignInToken('Bearer ' . $tokens['validMatching']['token'], $tokens['validMatching']['expectedEnvironmentUuid']);
        self::assertSame('acme-42', $valid->account->id);
        self::assertSame('Acme Ltd', $valid->account->name);
        self::assertSame('u-981', $valid->user->id);
        self::assertSame('Sam Lee', $valid->user->name);
        self::assertSame('sam@example.com', $valid->user->email);
        self::assertTrue($valid->user->emailVerified);

        $alt = SupportActor::fromSignInToken($tokens['validAlternateClaims']['token'], $tokens['validAlternateClaims']['expectedEnvironmentUuid']);
        self::assertSame('u-982', $alt->user->id);
        self::assertFalse($alt->user->emailVerified);

        foreach (['mismatchedEnvironment', 'missingEnvironment', 'missingAccount'] as $badCase) {
            try {
                SupportActor::fromSignInToken($tokens[$badCase]['token'], $tokens[$badCase]['expectedEnvironmentUuid']);
                self::fail("Expected InvalidArgumentException for {$badCase}");
            } catch (\InvalidArgumentException) {
                $this->addToAssertionCount(1);
            }
        }
    }

    /** @return array<string, mixed> */
    private static function loadFixture(): array
    {
        $decoded = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/support-desk.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($decoded);

        return $decoded;
    }

    private static function encode(mixed $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR);
    }
}
