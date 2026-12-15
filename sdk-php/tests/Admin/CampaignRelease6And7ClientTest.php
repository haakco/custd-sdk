<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Admin;

use HaakCo\Custd\Admin\CampaignEmail\CampaignContactFieldType;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyDefinition;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyDraft;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyEntry;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyEntryKind;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyStep;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyStepKind;
use HaakCo\Custd\Admin\CampaignEmail\CampaignLeadScoreFilter;
use HaakCo\Custd\Admin\CampaignEmail\CampaignMessageArchiveEraseRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignMessageArchiveFilter;
use HaakCo\Custd\Admin\CampaignEmail\CampaignTrackingMetricsFilter;
use HaakCo\Custd\Admin\CampaignEmail\CampaignTrackingSettingsRequest;
use HaakCo\Custd\Admin\CampaignEmail\CRMConnectorRequest;
use HaakCo\Custd\Admin\CampaignEmail\CRMSyncDeliveryState;
use HaakCo\Custd\Admin\CampaignEmail\CRMSyncRequest;
use HaakCo\Custd\Admin\CampaignEmail\EmailAddressCheckReason;
use HaakCo\Custd\Admin\CampaignEmail\EmailAddressCheckRequest;
use HaakCo\Custd\Admin\CampaignEmail\EmailAddressCheckStatus;
use HaakCo\Custd\Admin\CampaignEmail\InboundEmailDomainCreateRequest;
use HaakCo\Custd\Admin\CampaignEmail\InboundEmailEraseRequest;
use HaakCo\Custd\Admin\CampaignEmail\LeadScoreRuleRequest;
use HaakCo\Custd\Admin\CampaignEmail\LeadScoreTriggerKind;
use HaakCo\Custd\Admin\CampaignEmailClient;
use PHPUnit\Framework\TestCase;

final class CampaignRelease6And7ClientTest extends TestCase
{
    private const BASE = 'https://example.test/api/v1/campaign-email';

    public function test_release_7_journey_entry_and_action_steps_round_trip(): void
    {
        $payload = '{"uuid":"journey-7","version":1,"running":true,"name":"High intent","definition":'
            . '{"entry":{"kind":"score","minScore":0},"steps":['
            . '{"id":"qualify","kind":"condition","minScore":50,"otherwise":"done"},'
            . '{"id":"alert","kind":"notify_slack","messageTitle":"Hot lead","messageBody":"Reached 50 points"},'
            . '{"id":"hook","kind":"notify_webhook","webhookEvent":"lead.qualified"},'
            . '{"id":"sync","kind":"sync_crm","connectorId":"00000000-0000-4000-8000-000000000001"},'
            . '{"id":"done","kind":"exit"}'
            . ']},"contacts":{"active":1,"completed":0,"goal":0,"withdrawn":0,"failed":0},"emails":[]}';

        $calls = [];
        $client = new CampaignEmailClient('https://example.test', 'bearer', static function (...$request) use (&$calls, $payload): array {
            $calls[] = array_slice($request, 0, 3);

            return ['status' => 200, 'body' => $payload];
        });

        $definition = new CampaignJourneyDefinition(
            new CampaignJourneyEntry(CampaignJourneyEntryKind::SCORE, minScore: 0),
            [
                new CampaignJourneyStep('qualify', CampaignJourneyStepKind::CONDITION, otherwise: 'done', minScore: 50),
                new CampaignJourneyStep('alert', CampaignJourneyStepKind::NOTIFY_SLACK, messageTitle: 'Hot lead', messageBody: 'Reached 50 points'),
                new CampaignJourneyStep('hook', CampaignJourneyStepKind::NOTIFY_WEBHOOK, webhookEvent: 'lead.qualified'),
                new CampaignJourneyStep('sync', CampaignJourneyStepKind::SYNC_CRM, connectorId: '00000000-0000-4000-8000-000000000001'),
                new CampaignJourneyStep('done', CampaignJourneyStepKind::EXIT),
            ],
        );

        $created = $client->createJourney('acme', new CampaignJourneyDraft('High intent', $definition));

        self::assertEquals($definition, $created->definition);
        self::assertSame(0, $created->definition->entry->minScore);
        self::assertSame(50, $created->definition->steps[0]->minScore);
        self::assertSame('Hot lead', $created->definition->steps[1]->messageTitle);
        self::assertSame('Reached 50 points', $created->definition->steps[1]->messageBody);
        self::assertSame('lead.qualified', $created->definition->steps[2]->webhookEvent);
        self::assertSame('00000000-0000-4000-8000-000000000001', $created->definition->steps[3]->connectorId);

        $expected = json_decode($payload, false, flags: JSON_THROW_ON_ERROR);
        self::assertJsonStringEqualsJsonString(
            json_encode(['name' => $expected->name, 'definition' => $expected->definition], JSON_THROW_ON_ERROR),
            json_encode($calls[0][2], JSON_THROW_ON_ERROR),
        );
    }

    public function test_address_checks_and_inbound_email_operations(): void
    {
        $domainJson = '{"uuid":"dom-1","domain":"reply.acme.test","verifiedAt":"2026-12-11T10:00:00Z",'
            . '"emitContactEvent":true,"deliverWebhook":false,"retentionDays":14,"revokedAt":null,'
            . '"createdAt":"2026-12-11T09:00:00Z","updatedAt":"2026-12-11T10:00:00Z"}';

        $responses = [
            ['status' => 200, 'body' => '{"results":[{"input":"Info@Acme.Test","normalizedEmail":"info@acme.test","status":"valid","reason":"mx_found","isRole":true,"checkedAt":"2026-12-11T10:00:00Z"},{"input":"bad","status":"invalid","reason":"syntax","isRole":false,"checkedAt":"2026-12-11T10:00:00Z"}]}'],
            ['status' => 200, 'body' => '{"domains":[' . $domainJson . ']}'],
            ['status' => 201, 'body' => $domainJson],
            ['status' => 200, 'body' => '{"uuid":"dom-1","domain":"reply.acme.test","companyDomain":"acme.test",'
                . '"proofRecord":{"type":"TXT","name":"_custd-challenge.acme.test","value":"custd-domain-verification=abc"},'
                . '"emitContactEvent":true,"deliverWebhook":false,"retentionDays":14,'
                . '"createdAt":"2026-12-11T09:00:00Z","updatedAt":"2026-12-11T09:00:00Z"}'],
            ['status' => 204, 'body' => ''],
            ['status' => 200, 'body' => '{"deleted":3}'],
        ];
        $calls = [];
        $client = new CampaignEmailClient('https://example.test', 'bearer', static function (...$request) use (&$calls, &$responses): array {
            $calls[] = array_slice($request, 0, 3);

            return array_shift($responses);
        });

        $checked = $client->checkEmailAddresses('acme/sub', new EmailAddressCheckRequest(['Info@Acme.Test', 'bad']));
        self::assertCount(2, $checked->results);
        self::assertSame(EmailAddressCheckStatus::Valid, $checked->results[0]->status);
        self::assertSame(EmailAddressCheckReason::MxFound, $checked->results[0]->reason);
        self::assertTrue($checked->results[0]->isRole);
        self::assertNull($checked->results[1]->normalizedEmail);
        self::assertSame(EmailAddressCheckReason::Syntax, $checked->results[1]->reason);

        $listed = $client->listInboundEmailDomains('acme/sub');
        self::assertCount(1, $listed->domains);
        self::assertSame('reply.acme.test', $listed->domains[0]->domain);

        $created = $client->createInboundEmailDomain(
            'acme/sub',
            new InboundEmailDomainCreateRequest('reply.acme.test', emitContactEvent: true, deliverWebhook: false, retentionDays: 14),
        );
        self::assertSame('dom-1', $created->uuid);

        self::assertSame('2026-12-11T10:00:00Z', $created->verifiedAt);
        self::assertNull($created->proofRecord);

        $unverified = $client->verifyInboundEmailDomain('acme/sub', 'dom/1');
        self::assertNull($unverified->verifiedAt);
        self::assertSame('acme.test', $unverified->companyDomain);
        self::assertSame('_custd-challenge.acme.test', $unverified->proofRecord?->name);

        $client->revokeInboundEmailDomain('acme/sub', 'dom/1');

        $erased = $client->eraseInboundEmailMessages('acme/sub', new InboundEmailEraseRequest(email: 'info@acme.test'));
        self::assertSame(3, $erased->deleted);

        self::assertSame([
            ['POST', self::BASE . '/address-checks/acme%2Fsub', ['addresses' => ['Info@Acme.Test', 'bad']]],
            ['GET', self::BASE . '/inbound-domains/acme%2Fsub', null],
            ['POST', self::BASE . '/inbound-domains/acme%2Fsub', ['domain' => 'reply.acme.test', 'emitContactEvent' => true, 'deliverWebhook' => false, 'retentionDays' => 14]],
            ['POST', self::BASE . '/inbound-domains/acme%2Fsub/dom%2F1/verify', null],
            ['DELETE', self::BASE . '/inbound-domains/acme%2Fsub/dom%2F1', null],
            ['POST', self::BASE . '/inbound-messages/acme%2Fsub/erase', ['email' => 'info@acme.test']],
        ], $calls);
    }

    public function test_tracking_and_message_archive_operations(): void
    {
        $settingsJson = '{"trackingEnabled":true,"openTrackingEnabled":true,"clickTrackingEnabled":false,'
            . '"brandedBaseUrl":"https://track.acme.test","archiveEnabled":true,"archiveRetentionDays":90,'
            . '"operatorArchiveAllowed":true,"updatedAt":"2026-12-11T10:00:00Z"}';
        $metricsJson = '{"deliveryUuid":"del-1","journeyId":"j-1","counts":{"humanOpens":10,"automatedOpens":2,"humanClicks":4,"automatedClicks":1},'
            . '"byStep":[{"stepId":"welcome","emailVersion":"a","counts":{"humanOpens":10,"automatedOpens":2,"humanClicks":4,"automatedClicks":1}}]}';
        $archiveItemJson = '{"deliveryUuid":"del-1","messageUuid":"msg-1","templateId":"campaign_email",'
            . '"recipientEmail":"sam@acme.test","fromAddress":"news@acme.test","subject":"Hello","compressedBytes":512,'
            . '"sentAt":"2026-12-11T09:00:00Z","expiresAt":"2027-01-10T09:00:00Z"}';
        $archiveDetailJson = substr($archiveItemJson, 0, -1) . ',"html":"<p>Hi</p>","text":"Hi"}';

        $responses = [
            ['status' => 200, 'body' => $settingsJson],
            ['status' => 200, 'body' => $settingsJson],
            ['status' => 200, 'body' => $metricsJson],
            ['status' => 200, 'body' => '{"items":[' . $archiveItemJson . ']}'],
            ['status' => 200, 'body' => $archiveDetailJson],
            ['status' => 200, 'body' => '{"erasedCount":2}'],
        ];
        $calls = [];
        $client = new CampaignEmailClient('https://example.test', 'bearer', static function (...$request) use (&$calls, &$responses): array {
            $calls[] = array_slice($request, 0, 3);

            return array_shift($responses);
        });

        $settings = $client->getTrackingSettings('acme');
        self::assertTrue($settings->trackingEnabled);
        self::assertSame(90, $settings->archiveRetentionDays);

        $updated = $client->updateTrackingSettings(
            'acme',
            new CampaignTrackingSettingsRequest(true, true, false, 'https://track.acme.test', true, 90),
        );
        self::assertSame('https://track.acme.test', $updated->brandedBaseUrl);

        $metrics = $client->getTrackingMetrics('acme', new CampaignTrackingMetricsFilter(deliveryUuid: 'del-1', runId: 'run-1', journeyId: 'j-1'));
        self::assertSame(10, $metrics->counts->humanOpens);
        self::assertCount(1, $metrics->byStep);
        self::assertSame('welcome', $metrics->byStep[0]->stepId);

        $archives = $client->listMessageArchives('acme', new CampaignMessageArchiveFilter(recipient: 'sam@acme.test', deliveryUuid: 'del-1'));
        self::assertCount(1, $archives->items);
        self::assertSame(512, $archives->items[0]->compressedBytes);

        $detail = $client->getMessageArchive('acme', 'del/1');
        self::assertSame('<p>Hi</p>', $detail->html);
        self::assertSame('Hi', $detail->text);

        $erased = $client->eraseMessageArchives('acme', new CampaignMessageArchiveEraseRequest(recipientEmail: 'sam@acme.test', deliveryUuid: 'del-1'));
        self::assertSame(2, $erased->erasedCount);

        self::assertSame([
            ['GET', self::BASE . '/tracking-settings/acme', null],
            ['PUT', self::BASE . '/tracking-settings/acme', [
                'trackingEnabled' => true,
                'openTrackingEnabled' => true,
                'clickTrackingEnabled' => false,
                'brandedBaseUrl' => 'https://track.acme.test',
                'archiveEnabled' => true,
                'archiveRetentionDays' => 90,
            ]],
            ['GET', self::BASE . '/tracking-metrics/acme?deliveryUuid=del-1&runId=run-1&journeyId=j-1', null],
            ['GET', self::BASE . '/archives/acme?recipient=sam%40acme.test&deliveryUuid=del-1', null],
            ['GET', self::BASE . '/archives/acme/del%2F1', null],
            ['POST', self::BASE . '/archives/acme/erase', ['recipientEmail' => 'sam@acme.test', 'deliveryUuid' => 'del-1']],
        ], $calls);
    }

    public function test_lead_scoring_and_crm_connector_operations(): void
    {
        $ruleJson = '{"uuid":"rule-1","name":"Enterprise plan","enabled":true,"triggerKind":"field",'
            . '"fieldKey":"plan","fieldType":"text","textValue":"enterprise","points":25,"maxPerContact":1,'
            . '"createdAt":"2026-12-11T09:00:00Z","updatedAt":"2026-12-11T10:00:00Z"}';
        $connectorJson = '{"uuid":"conn-1","name":"Sales CRM","endpointUrl":"https://crm.acme.test/sync",'
            . '"authHeaderName":"Authorization","hasCredential":true,"fieldMapping":{"email":"email","score":"score"},'
            . '"enabled":true,"createdAt":"2026-12-11T09:00:00Z","updatedAt":"2026-12-11T10:00:00Z"}';
        $revokedConnectorJson = substr($connectorJson, 0, -1) . ',"revokedAt":"2026-12-11T11:00:00Z"}';
        $deliveryJson = '{"uuid":"syn-1","connectorId":"conn-1","idempotencyKey":"idem-1","email":"sam@acme.test",'
            . '"payloadHash":"abc123","state":"pending","attemptCount":0,"createdAt":"2026-12-11T10:00:00Z","updatedAt":"2026-12-11T10:00:00Z"}';

        $responses = [
            ['status' => 200, 'body' => '{"rules":[' . $ruleJson . ']}'],
            ['status' => 201, 'body' => $ruleJson],
            ['status' => 200, 'body' => $ruleJson],
            ['status' => 204, 'body' => ''],
            ['status' => 200, 'body' => '{"scores":[{"email":"sam@acme.test","score":75,"updatedAt":"2026-12-11T10:00:00Z"}]}'],
            ['status' => 200, 'body' => '{"connectors":[' . $connectorJson . ']}'],
            ['status' => 201, 'body' => $connectorJson],
            ['status' => 200, 'body' => $connectorJson],
            ['status' => 200, 'body' => $revokedConnectorJson],
            ['status' => 202, 'body' => $deliveryJson],
            ['status' => 200, 'body' => '{"deliveries":[' . $deliveryJson . ']}'],
        ];
        $calls = [];
        $client = new CampaignEmailClient('https://example.test', 'bearer', static function (...$request) use (&$calls, &$responses): array {
            $calls[] = array_slice($request, 0, 3);

            return array_shift($responses);
        });

        $ruleReq = new LeadScoreRuleRequest(
            name: 'Enterprise plan',
            triggerKind: LeadScoreTriggerKind::Field,
            points: 25,
            enabled: true,
            fieldKey: 'plan',
            fieldType: CampaignContactFieldType::Text,
            textValue: 'enterprise',
            maxPerContact: 1,
        );

        self::assertCount(1, $client->listLeadScoreRules('acme')->rules);
        $createdRule = $client->createLeadScoreRule('acme', $ruleReq);
        self::assertSame(LeadScoreTriggerKind::Field, $createdRule->triggerKind);
        self::assertSame('text', $createdRule->fieldType);
        self::assertSame(25, $client->updateLeadScoreRule('acme', 'rule/1', $ruleReq)->points);
        $client->deleteLeadScoreRule('acme', 'rule/1');

        $scores = $client->listLeadScores('acme', new CampaignLeadScoreFilter(email: 'sam@acme.test', limit: 25));
        self::assertCount(1, $scores->scores);
        self::assertSame(75, $scores->scores[0]->score);

        self::assertCount(1, $client->listCRMConnectors('acme')->connectors);
        $connReq = new CRMConnectorRequest(
            name: 'Sales CRM',
            endpointUrl: 'https://crm.acme.test/sync',
            authHeaderName: 'Authorization',
            credential: 'Bearer secret',
            fieldMapping: ['email' => 'email', 'score' => 'score'],
            enabled: true,
        );
        $createdConn = $client->createCRMConnector('acme', $connReq);
        self::assertTrue($createdConn->hasCredential);
        self::assertSame(['email' => 'email', 'score' => 'score'], $createdConn->fieldMapping);

        $updateConnReq = new CRMConnectorRequest(
            name: 'Sales CRM',
            endpointUrl: 'https://crm.acme.test/sync',
            clearCredential: true,
            fieldMapping: [],
            enabled: false,
        );
        self::assertSame('conn-1', $client->updateCRMConnector('acme', 'conn/1', $updateConnReq)->uuid);
        self::assertSame('2026-12-11T11:00:00Z', $client->revokeCRMConnector('acme', 'conn/1')->revokedAt);

        $delivery = $client->queueCRMSync('acme', 'conn/1', new CRMSyncRequest('sam@acme.test', 'idem-1'));
        self::assertSame(CRMSyncDeliveryState::Pending, $delivery->state);

        $deliveries = $client->listCRMSyncDeliveries('acme', 'conn/1', 50);
        self::assertCount(1, $deliveries->deliveries);
        self::assertSame('syn-1', $deliveries->deliveries[0]->uuid);

        self::assertSame([
            ['GET', self::BASE . '/lead-scoring/rules/acme'],
            ['POST', self::BASE . '/lead-scoring/rules/acme'],
            ['PUT', self::BASE . '/lead-scoring/rules/acme/rule%2F1'],
            ['DELETE', self::BASE . '/lead-scoring/rules/acme/rule%2F1'],
            ['GET', self::BASE . '/lead-scoring/scores/acme?email=sam%40acme.test&limit=25'],
            ['GET', self::BASE . '/crm-connectors/acme'],
            ['POST', self::BASE . '/crm-connectors/acme'],
            ['PUT', self::BASE . '/crm-connectors/acme/conn%2F1'],
            ['POST', self::BASE . '/crm-connectors/acme/conn%2F1/revoke'],
            ['POST', self::BASE . '/crm-connectors/acme/conn%2F1/sync'],
            ['GET', self::BASE . '/crm-connectors/acme/conn%2F1/deliveries?limit=50'],
        ], array_map(static fn (array $call): array => [$call[0], $call[1]], $calls));

        self::assertSame(
            '{"name":"Sales CRM","endpointUrl":"https:\/\/crm.acme.test\/sync","clearCredential":true,"fieldMapping":{},"enabled":false}',
            json_encode($calls[7][2], JSON_THROW_ON_ERROR),
        );
        self::assertSame(['email' => 'sam@acme.test', 'idempotencyKey' => 'idem-1'], $calls[9][2]);
    }
}
