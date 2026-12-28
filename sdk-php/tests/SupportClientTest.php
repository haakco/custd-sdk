<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\App\CreateEnvironmentServerCredentialRequest;
use HaakCo\Custd\Admin\App\UpdateEnvironmentServerCredentialRequest;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Support\AccountRef;
use HaakCo\Custd\Support\ActorUser;
use HaakCo\Custd\Support\AddMailboxSourceRequest;
use HaakCo\Custd\Support\AddMessageRequest;
use HaakCo\Custd\Support\AddStaffNoteRequest;
use HaakCo\Custd\Support\AssignTicketRequest;
use HaakCo\Custd\Support\ChangeTicketTagsRequest;
use HaakCo\Custd\Support\ConnectEnvironmentRequest;
use HaakCo\Custd\Support\CreateDeskRequest;
use HaakCo\Custd\Support\CreateDownloadLinkRequest;
use HaakCo\Custd\Support\CreateMailboxRequest;
use HaakCo\Custd\Support\CreateTicketLinkRequest;
use HaakCo\Custd\Support\EnvironmentNoticeStaff;
use HaakCo\Custd\Support\HeldMailFailure;
use HaakCo\Custd\Support\LinkTicketAccountRequest;
use HaakCo\Custd\Support\ListQueueQuery;
use HaakCo\Custd\Support\ListTicketsQuery;
use HaakCo\Custd\Support\MarkReadRequest;
use HaakCo\Custd\Support\MergeTicketRequest;
use HaakCo\Custd\Support\MoveTicketMailboxRequest;
use HaakCo\Custd\Support\OpenStaffTicketRequest;
use HaakCo\Custd\Support\OpenTicketRequest;
use HaakCo\Custd\Support\RenameTagRequest;
use HaakCo\Custd\Support\ReplyStaffTicketRequest;
use HaakCo\Custd\Support\ResolveTicketRequest;
use HaakCo\Custd\Support\SaveDraftRequest;
use HaakCo\Custd\Support\SavedReplyRequest;
use HaakCo\Custd\Support\ScheduleStaffReplyRequest;
use HaakCo\Custd\Support\SendSourceTestRequest;
use HaakCo\Custd\Support\SetTicketPriorityRequest;
use HaakCo\Custd\Support\SnoozeTicketRequest;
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
        $inbox = $support->listQueue(new ListQueueQuery(view: 'waiting', query: 'backups'));
        self::assertCount(1, $inbox->items);
        self::assertSame('rate_limited', $inbox->heldReasons[0]->reason);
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
        $status = $support->getDeskStatus($ids['deskUuid']);
        self::assertSame(1, $status->failedDeliveryCount);
        self::assertSame(25, $status->usageToday->emailsSent);
        self::assertSame(5000, $status->fairUseCaps->maxEmailsPerDay);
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

    public function testSf8StaffRoutesAndPublicMessageAttachments(): void
    {
        $fixture = self::loadFixture();
        $ids = $fixture['ids'];
        $staff = $fixture['staff'];
        $att = $fixture['uploadAttachmentResponse'];
        $msgWithAtt = $fixture['addMessageResponse'];
        $msgWithAtt['attachments'] = [$att];
        $deskEnv = [
            'deskUuid' => $ids['deskUuid'],
            'environmentUuid' => $ids['environmentUuid'],
            'appName' => 'Meridian',
            'createdAt' => '2026-12-21T00:00:00Z',
            'updatedAt' => '2026-12-21T00:00:00Z',
        ];
        $sourceNoUpdated = [
            'sourceUuid' => 'src-1',
            'mailboxUuid' => $ids['mailboxUuid'],
            'sourceSlug' => 'email',
            'state' => 'active',
            'intakeAddress' => 'support@reply.custd.com',
            'testVerified' => false,
            'createdAt' => '2026-12-21T00:00:00Z',
        ];
        $ticketLink = [
            'linkUuid' => 'lnk-1',
            'kind' => 'error_issue',
            'id' => 'iss-1',
            'appEnvironmentUuid' => $ids['environmentUuid'],
            'consolePath' => '/errors/iss-1',
            'staffOnly' => true,
            'createdAt' => '2026-12-21T00:00:00Z',
        ];
        $queue = [
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['items' => [$deskEnv]])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($deskEnv)],
            ['status' => 204, 'headers' => [], 'body' => ''],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($sourceNoUpdated)],
            ['status' => 204, 'headers' => [], 'body' => ''],
            ['status' => 202, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['messageId' => 'msg-test-1', 'sentAt' => '2026-12-21T00:00:00Z', 'sentTo' => 'ops@example.com', 'sourceUuid' => 'src-1'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['openedCount' => 1, 'failedCount' => 2, 'failures' => [['inboundUuid' => 'in-1', 'code' => 'rate_limited', 'message' => 'Too many emails'], ['inboundUuid' => 'in-2', 'message' => 'Try again']], 'tickets' => [$staff['staffTicket']]])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($ticketLink)],
            ['status' => 204, 'headers' => [], 'body' => ''],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['listQueueResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['staffTicket'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($staff['staffTicket'])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($att)],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['downloadLinkResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/octet-stream'], 'body' => 'raw-file-bytes'],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['items' => [['requester' => $fixture['anonymiseRequesterResponse'], 'ticketCount' => 4]]])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['anonymiseRequesterResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($fixture['eraseAccountResponse'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/zip'], 'body' => 'PKzip'],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($msgWithAtt)],
        ];
        /** @var list<array{method: string, url: string, body: mixed, headers: array<string, string>}> $calls */
        $calls = [];
        $transport = static function (string $method, string $url, mixed $body, string $token, array $headers) use (&$queue, &$calls): array {
            $calls[] = ['method' => $method, 'url' => $url, 'body' => $body, 'headers' => $headers];

            return array_shift($queue);
        };
        $client = new CustdClient(self::BASE, 'staff-token', ['admin_http_client' => $transport]);
        $support = $client->support();
        $d = $ids['deskUuid'];
        $e = $ids['environmentUuid'];
        $m = $ids['mailboxUuid'];
        $t = $ids['ticketUuid'];

        self::assertSame('Meridian', $support->listEnvironments($d)->items[0]->appName);
        self::assertSame($e, $support->connectEnvironment($d, $e, new ConnectEnvironmentRequest('Meridian'))->environmentUuid);
        $support->disconnectEnvironment($d, $e);

        $src = $support->addMailboxSource($d, $m, new AddMailboxSourceRequest('email'));
        self::assertSame('src-1', $src->sourceUuid);
        self::assertNull($src->updatedAt);
        $support->deleteMailboxSource($d, 'src-1');
        self::assertSame('msg-test-1', $support->testMailboxSource($d, 'src-1', new SendSourceTestRequest('ops@example.com'))->messageId);
        $opened = $support->openHeldMailboxMail($d, 'src-1');
        self::assertSame([1, 2], [$opened->openedCount, $opened->failedCount]);
        self::assertEquals([
            new HeldMailFailure('in-1', 'Too many emails', 'rate_limited'),
            new HeldMailFailure('in-2', 'Try again'),
        ], $opened->failures);

        $link = $support->addStaffTicketLink($d, $t, new CreateTicketLinkRequest('error_issue', 'iss-1'));
        self::assertNull($link->url);
        self::assertSame('/errors/iss-1', $link->consolePath);
        self::assertSame($e, $link->appEnvironmentUuid);
        $support->deleteStaffTicketLink($d, $t, 'lnk-1');

        self::assertCount(1, $support->listQueue(new ListQueueQuery(errorUuid: 'iss-1'))->items);
        self::assertSame($t, $support->moveTicketMailbox($d, $t, new MoveTicketMailboxRequest($m))->ticketUuid);
        self::assertSame($t, $support->linkTicketAccount($d, $t, new LinkTicketAccountRequest('acme-42', $e, 'Acme Ltd'))->ticketUuid);

        self::assertSame($ids['attachmentUuid'], $support->uploadStaffAttachment($d, 'trace.txt', 'hello')->attachmentUuid);
        self::assertStringContainsString('tok-123', $support->createStaffAttachmentLink($d, $ids['attachmentUuid'], new CreateDownloadLinkRequest(disposition: 'inline', ttlSeconds: 60))->url);
        self::assertSame('raw-file-bytes', $support->downloadAttachmentByToken('tok-123'));

        $found = $support->searchRequesters($d, 'sam@example.com');
        self::assertCount(1, $found->items);
        self::assertSame(4, $found->items[0]->ticketCount);
        self::assertSame('Deleted user', $support->anonymiseStaffRequester($d, $ids['requesterId'])->name);
        self::assertSame(1, $support->eraseStaffAccount($d, $ids['accountId'])->erasedTickets);
        $sink = self::sink();
        $download = $support->downloadExport($d, $ids['exportUuid'], $sink);
        rewind($sink);
        self::assertSame('PKzip', stream_get_contents($sink));
        self::assertSame(5, $download->byteSize);

        $msg = $support->environment($e)->addMessage(
            $t,
            new AddMessageRequest($ids['accountId'], new ActorUser('u-981', 'Sam Lee', 'sam@example.com', true), 'See attachment'),
            'idem-msg-att',
        );
        self::assertCount(1, $msg->attachments);
        self::assertSame($ids['attachmentUuid'], $msg->attachments[0]->attachmentUuid);

        self::assertSame('GET', $calls[0]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/environments", $calls[0]['url']);
        self::assertSame('PUT', $calls[1]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/environments/{$e}", $calls[1]['url']);
        self::assertSame('DELETE', $calls[2]['method']);
        self::assertSame('POST', $calls[3]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/mailboxes/{$m}/sources", $calls[3]['url']);
        self::assertSame('DELETE', $calls[4]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/sources/src-1", $calls[4]['url']);
        self::assertSame('POST', $calls[5]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/sources/src-1/test", $calls[5]['url']);
        self::assertSame('POST', $calls[6]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/sources/src-1/open-held", $calls[6]['url']);
        self::assertSame('POST', $calls[7]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/staff/tickets/{$t}/links", $calls[7]['url']);
        self::assertSame('DELETE', $calls[8]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/staff/tickets/{$t}/links/lnk-1", $calls[8]['url']);
        self::assertSame(self::BASE . '/api/v1/support/queue?errorUuid=iss-1', $calls[9]['url']);
        self::assertSame('PUT', $calls[10]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/staff/tickets/{$t}/mailbox", $calls[10]['url']);
        self::assertSame('PUT', $calls[11]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/staff/tickets/{$t}/account", $calls[11]['url']);
        self::assertSame('POST', $calls[12]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/staff/attachments", $calls[12]['url']);
        self::assertStringContainsString('multipart/form-data; boundary=', $calls[12]['headers']['Content-Type'] ?? '');
        self::assertSame('POST', $calls[13]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/staff/attachments/{$ids['attachmentUuid']}/link", $calls[13]['url']);
        self::assertSame('GET', $calls[14]['method']);
        self::assertSame(self::BASE . '/api/v1/support/downloads/tok-123', $calls[14]['url']);
        self::assertSame('GET', $calls[15]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/staff/requesters?email=sam%40example.com", $calls[15]['url']);
        self::assertSame('POST', $calls[16]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/staff/requesters/{$ids['requesterId']}/anonymise", $calls[16]['url']);
        self::assertSame('DELETE', $calls[17]['method']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/staff/accounts/{$ids['accountId']}", $calls[17]['url']);
        self::assertSame(self::BASE . "/api/v1/support/desks/{$d}/exports/{$ids['exportUuid']}?download=true", $calls[18]['url']);
    }

    public function testWorksAnInboxAndTakesAReplyBack(): void
    {
        $staff = self::loadFixture()['staff'];
        $api = self::BASE . '/api/v1/support';
        $ticket = $api . '/desks/desk-1/staff/tickets/ticket-1';
        $answers = [
            $api . '/staff' => $staff['staffMembersResponse'],
            $api . '/queue/summary' => $staff['queueSummaryResponse'],
            $api . '/queue/live-grant' => $staff['queueLiveGrantResponse'],
            $ticket . '/reopen' => $staff['staffTicketDetailResponse']['ticket'],
            $ticket . '/scheduled-replies' => $staff['scheduledReplyResponse'],
            $ticket . '/scheduled-replies/scheduled-1' => $staff['scheduledReplyResponse'],
        ];
        $sent = [];
        $transport = static function (string $method, string $url, mixed $payload) use (&$sent, $answers): array {
            $sent[] = [$method, $url, $payload];

            return ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($answers[$url])];
        };
        $support = (new CustdClient(self::BASE, 'staff-token', ['admin_http_client' => $transport]))->support();

        self::assertTrue($support->listStaff()->items[0]->isYou);
        self::assertSame(3, $support->getQueueSummary()->unread);
        self::assertSame('inbox', $support->createQueueLiveGrant()->channel);
        $support->reopenStaffTicket('desk-1', 'ticket-1');
        $request = new ScheduleStaffReplyRequest(new ReplyStaffTicketRequest('All fixed.'), true);
        $held = $support->scheduleStaffReply('desk-1', 'ticket-1', $request, 'idem-1');
        self::assertSame(['file-1'], $held->attachmentUuids);
        self::assertSame('All fixed.', $support->cancelScheduledReply('desk-1', 'ticket-1', $held->scheduledReplyUuid)->text);
        self::assertSame(
            [
                ['GET', $api . '/staff'],
                ['GET', $api . '/queue/summary'],
                ['POST', $api . '/queue/live-grant'],
                ['POST', $ticket . '/reopen'],
                ['POST', $ticket . '/scheduled-replies'],
                ['DELETE', $ticket . '/scheduled-replies/scheduled-1'],
            ],
            array_map(static fn (array $call): array => array_slice($call, 0, 2), $sent),
        );
        self::assertSame('{"text":"All fixed.","resolve":true}', $sent[4][2]);
    }

    public function testSortsTickets(): void
    {
        $calls = self::loadFixture()['staff']['sortingCalls'];
        $sent = [];
        $transport = static function (string $method, string $url, mixed $payload) use (&$sent, $calls): array {
            $answer = $calls[count($sent)]['answer'] ?? null;
            $call = ['method' => $method, 'path' => substr($url, strlen(self::BASE . '/api/v1/support'))];
            $sent[] = is_string($payload) ? [...$call, 'body' => json_decode($payload, true, 512, JSON_THROW_ON_ERROR)] : $call;

            return $answer === null
                ? ['status' => 204, 'headers' => [], 'body' => '']
                : ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($answer)];
        };
        $support = (new CustdClient(self::BASE, 'staff-token', ['admin_http_client' => $transport]))->support();
        $text = new SavedReplyRequest('Password reset', 'Hi {name}, use the reset link.');

        self::assertSame(7, $support->listTags('desk-1')->tags[0]->ticketCount);
        self::assertSame('Billing', $support->renameTag('desk-1', 'tag-1', new RenameTagRequest('Billing'))->name);
        $support->deleteTag('desk-1', 'tag-1');
        $change = new ChangeTicketTagsRequest(['Billing'], ['Old']);
        self::assertSame('tag-1', $support->changeTicketTags('desk-1', 'ticket-1', $change)->tags[0]->tagUuid);
        self::assertSame('Password reset', $support->listSavedReplies('desk-1')->savedReplies[0]->title);
        self::assertSame('reply-1', $support->createSavedReply('desk-1', $text)->savedReplyUuid);
        self::assertSame($text->text, $support->updateSavedReply('desk-1', 'reply-1', $text)->text);
        $support->deleteSavedReply('desk-1', 'reply-1');
        self::assertSame('urgent', $support->setTicketPriority('desk-1', 'ticket-1', new SetTicketPriorityRequest('urgent'))->priority);
        $until = new SnoozeTicketRequest('2026-12-21T09:00:00Z');
        self::assertNotNull($support->snoozeTicket('desk-1', 'ticket-1', $until)->snoozedUntil);
        $support->wakeTicket('desk-1', 'ticket-1');
        self::assertSame(1043, $support->mergeTicket('desk-1', 'ticket-1', new MergeTicketRequest('ticket-2'))->mergedInto?->number);
        self::assertNull($support->unmergeTicket('desk-1', 'ticket-1')->mergedInto);

        $expected = array_map(static function (array $call): array {
            unset($call['answer']);

            return $call;
        }, $calls);
        self::assertSame($expected, $sent);
    }

    public function testListsAndChangesWhoGetsTicketEmails(): void
    {
        $body = self::encode(self::loadFixture()['staff']['ticketEmailStaffResponse']);
        $sent = [];
        $transport = static function (string $method, string $url, mixed $payload) use (&$sent, $body): array {
            $sent[] = [$method, $url, $payload];

            return ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => $body];
        };
        $support = (new CustdClient(self::BASE, 'staff-token', ['admin_http_client' => $transport]))->support();

        $list = $support->listTicketEmailStaff();
        self::assertSame('priya@example.com', $list->items[0]->email);
        self::assertFalse($list->items[0]->enabled);
        self::assertTrue($support->setTicketEmailStaff('user-1', false)->everyoneTurnedOff);
        self::assertSame(['GET', self::BASE . '/api/v1/support/ticket-emails/staff'], array_slice($sent[0], 0, 2));
        self::assertSame(['PUT', self::BASE . '/api/v1/support/ticket-emails/staff/user-1', '{"enabled":false}'], $sent[1]);
    }

    public function testSf14OptionalFieldsDecodeAndDefaultSafely(): void
    {
        $desk = \HaakCo\Custd\Support\Desk::fromPayload((object) [
            'deskUuid' => 'd-1',
            'name' => 'Support',
            'enabled' => true,
            'retentionDays' => 365,
            'autoResolveDays' => 7,
            'autoCloseDays' => 30,
            'reminderHours' => 24,
            'heldCount' => 3,
            'createdAt' => '2026-12-21T00:00:00Z',
            'updatedAt' => '2026-12-21T00:00:00Z',
        ]);
        self::assertSame(3, $desk->heldCount);

        $mailbox = \HaakCo\Custd\Support\Mailbox::fromPayload((object) [
            'mailboxUuid' => 'm-1',
            'deskUuid' => 'd-1',
            'name' => 'General',
            'senderName' => 'Support',
            'staffNoticeMode' => 'all',
            'isDefault' => true,
            'heldCount' => 2,
            'sources' => [
                (object) [
                    'sourceUuid' => 'src-1',
                    'mailboxUuid' => 'm-1',
                    'sourceSlug' => 'email',
                    'state' => 'active',
                    'heldCount' => 2,
                    'createdAt' => '2026-12-21T00:00:00Z',
                ],
            ],
            'createdAt' => '2026-12-21T00:00:00Z',
            'updatedAt' => '2026-12-21T00:00:00Z',
        ]);
        self::assertSame(2, $mailbox->heldCount);
        self::assertSame(2, $mailbox->sources[0]->heldCount);

        $ticket = (object) [
            'ticketUuid' => 't-1',
            'deskUuid' => 'd-1',
            'number' => 1,
            'mailboxUuid' => 'm-1',
            'sourceSlug' => 'email',
            'statusSlug' => 'waiting_on_support',
            'isInternal' => false,
            'openedAt' => '2026-12-21T00:00:00Z',
            'lastMessageAt' => '2026-12-21T00:00:00Z',
            'lastSequence' => 1,
            'subject' => 'Help',
            'hasFailedDelivery' => true,
        ];
        $queue = \HaakCo\Custd\Support\ListQueueResponse::fromPayload((object) [
            'items' => [
                (object) [
                    'ticket' => $ticket,
                    'deskName' => 'Support',
                    'mailboxName' => 'General',
                    'unreadCount' => 1,
                    'hasFailedDelivery' => true,
                ],
            ],
            'totalCount' => 1,
            'heldCount' => 4,
            'heldSourceUuid' => 'src-9',
            'heldDeskUuid' => 'd-9',
        ]);
        self::assertSame(4, $queue->heldCount);
        self::assertSame('src-9', $queue->heldSourceUuid);
        self::assertSame('d-9', $queue->heldDeskUuid);
        self::assertTrue($queue->items[0]->hasFailedDelivery);
        self::assertTrue($queue->items[0]->ticket->hasFailedDelivery);

        $writer = \HaakCo\Custd\Support\ActiveWriter::fromPayload((object) [
            'staffUserUuid' => 'u-1',
            'authorName' => 'Ada Lovelace',
            'kindSlug' => 'reply',
            'updatedAt' => '2026-12-21T00:00:00Z',
        ]);
        self::assertSame('Ada Lovelace', $writer->authorName);

        $writerNoName = \HaakCo\Custd\Support\ActiveWriter::fromPayload((object) [
            'staffUserUuid' => 'u-2',
            'kindSlug' => 'note',
            'updatedAt' => '2026-12-21T00:00:00Z',
        ]);
        self::assertNull($writerNoName->authorName);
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

    public function testAnExportThatIsNotReadyIsReportedAsASupportRefusal(): void
    {
        $transport = static fn (): array => [
            'status' => 409,
            'headers' => ['content-type' => 'application/problem+json'],
            'body' => '{"type":"about:blank","title":"Conflict","status":409,"detail":"The export is not ready.","code":"export_not_ready"}',
        ];
        $support = (new CustdClient(self::BASE, 'staff-token', ['admin_http_client' => $transport]))->support();
        $sink = self::sink();
        try {
            $support->downloadExport('desk-1', 'export-1', $sink);
            self::fail('expected the download to be refused');
        } catch (SupportException $refusal) {
            self::assertSame(409, $refusal->status);
            self::assertSame('export_not_ready', $refusal->problemCode);
            self::assertFalse($refusal->unavailable);
        }
        self::assertSame(0, ftell($sink));
    }

    /** @return resource */
    private static function sink()
    {
        $sink = fopen('php://memory', 'w+b');
        self::assertIsResource($sink);

        return $sink;
    }
}
