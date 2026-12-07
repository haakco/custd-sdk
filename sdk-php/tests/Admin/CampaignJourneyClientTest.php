<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Admin;

use HaakCo\Custd\Admin\CampaignEmail\CampaignContactEvent;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyDefinition;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyDraft;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyEntry;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyEntryKind;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyRunRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyStep;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyStepKind;
use HaakCo\Custd\Admin\CampaignEmailClient;
use HaakCo\Custd\Admin\EmailRelay\CampaignTestSelection;
use PHPUnit\Framework\TestCase;

final class CampaignJourneyClientTest extends TestCase
{
    private const BASE = 'https://example.test/api/v1/campaign-email';

    private const JOURNEY = '{"uuid":"journey/1","version":2,"running":false,"name":"New customers","definition":'
        . '{"entry":{"kind":"signup"},"steps":[{"id":"hello","kind":"send","email":{"revision":"rev-a","values":{}},'
        . '"emailB":{"revision":"rev-b","values":{"name":"Sam"}}},{"id":"pause","kind":"wait","waitHours":24},'
        . '{"id":"check","kind":"condition","event":"trial.started","otherwise":"done"},{"id":"done","kind":"exit"}],'
        . '"goal":"purchase.made"},"contacts":{"active":4,"completed":3,"goal":2,"withdrawn":1,"failed":0},'
        . '"emails":[{"stepId":"hello","version":"b","sent":5,"goals":2,"linkQuery":"utm_campaign=hello"}]}';

    public function test_journeys_use_the_company_routes_and_keep_their_steps(): void
    {
        $calls = [];
        $client = new CampaignEmailClient('https://example.test', 'bearer', static function (...$request) use (&$calls): array {
            $calls[] = array_slice($request, 0, 3);

            return ['status' => 200, 'body' => $request[0] === 'GET' ? '{"journeys":[' . self::JOURNEY . ']}' : self::JOURNEY];
        });
        $definition = new CampaignJourneyDefinition(
            new CampaignJourneyEntry(CampaignJourneyEntryKind::SIGNUP),
            [
                new CampaignJourneyStep(
                    'hello',
                    CampaignJourneyStepKind::SEND,
                    email: new CampaignTestSelection('rev-a', []),
                    emailB: new CampaignTestSelection('rev-b', ['name' => 'Sam']),
                ),
                new CampaignJourneyStep('pause', CampaignJourneyStepKind::WAIT, waitHours: 24),
                new CampaignJourneyStep('check', CampaignJourneyStepKind::CONDITION, event: 'trial.started', otherwise: 'done'),
                new CampaignJourneyStep('done', CampaignJourneyStepKind::EXIT),
            ],
            'purchase.made',
        );
        $draft = new CampaignJourneyDraft('New customers', $definition);

        $listed = $client->listJourneys('acme/child')->journeys[0];
        self::assertEquals($definition, $listed->definition);
        self::assertSame(2, $listed->contacts->goal);
        self::assertSame('b', $listed->emails[0]->version);
        self::assertSame(2, $client->createJourney('acme/child', $draft)->version);
        self::assertNull($client->saveJourney('acme/child', 'journey/1', $draft)->startedAt);
        self::assertFalse($client->runJourney('acme/child', 'journey/1', new CampaignJourneyRunRequest(false))->running);

        $root = self::BASE . '/journeys/acme%2Fchild';
        self::assertSame(
            [['GET', $root], ['POST', $root], ['PUT', $root . '/journey%2F1'], ['PUT', $root . '/journey%2F1/running']],
            array_map(static fn (array $call): array => [$call[0], $call[1]], $calls),
        );
        $journey = json_decode(self::JOURNEY, false, flags: JSON_THROW_ON_ERROR);
        $body = json_encode(['name' => $journey->name, 'definition' => $journey->definition], JSON_THROW_ON_ERROR);
        self::assertSame($body, json_encode($calls[1][2], JSON_THROW_ON_ERROR));
        self::assertSame($body, json_encode($calls[2][2], JSON_THROW_ON_ERROR));
        self::assertSame(['running' => false], $calls[3][2]);
    }

    public function test_contact_event_sends_its_id_and_reports_a_repeat(): void
    {
        $calls = [];
        $client = new CampaignEmailClient('https://example.test', 'bearer', static function (...$request) use (&$calls): array {
            $calls[] = array_slice($request, 0, 3);

            return ['status' => 200, 'body' => '{"recorded":false}'];
        });
        $event = new CampaignContactEvent('event-1', 'sample@example.test', 'trial.started', '2026-12-08T10:00:00Z');

        self::assertFalse($client->recordContactEvent('acme', $event)->recorded);
        self::assertSame([['POST', self::BASE . '/contacts/acme/events', [
            'id' => 'event-1', 'email' => 'sample@example.test', 'name' => 'trial.started', 'occurredAt' => '2026-12-08T10:00:00Z',
        ]]], $calls);
    }
}
