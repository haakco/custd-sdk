<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\CampaignEmail\CampaignRunScheduleRequest;
use HaakCo\Custd\Admin\EmailRelay\CampaignTestSelection;
use HaakCo\Custd\Admin\Notification\NotificationWebhookCreateRequest;
use HaakCo\Custd\Admin\OAuth\OAuthClientCreateRequest;
use HaakCo\Custd\Admin\ReportingPack\QueryHint;
use HaakCo\Custd\Admin\Site\MobileErrorKeyCreateRequest;
use HaakCo\Custd\Admin\Site\SiteCreateRequest;
use HaakCo\Custd\Admin\Site\SiteIngestTarget;
use HaakCo\Custd\AppHosting\GitHubCallbackRequest;
use HaakCo\Custd\Ingest\CleanupPlanCreateRequest;
use HaakCo\Custd\Reporting\Data\RequestedFilter;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** Optional request fields reach the wire under the contract's names when set, and stay off it when unset. */
final class RequestFieldTest extends TestCase
{
    /**
     * @param array<string, mixed> $expected
     * @param array<string, mixed> $sent
     */
    #[DataProvider('requests')]
    public function testOptionalFieldsAreSentOnlyWhenSet(array $expected, array $sent): void
    {
        self::assertEquals($expected, $sent);
    }

    /** @return iterable<string, array{array<string, mixed>, array<string, mixed>}> */
    public static function requests(): iterable
    {
        $webhook = ['companySlug' => 'acme', 'enabled' => true, 'endpoint' => 'https://a.example', 'name' => 'alerts'];
        yield 'webhook' => [$webhook, (new NotificationWebhookCreateRequest('acme', true, 'https://a.example', 'alerts'))->serialise()];
        yield 'scoped webhook' => [
            $webhook + ['appSlug' => 'app', 'environmentId' => 'env-1', 'eventTypes' => ['deploy.failed']],
            (new NotificationWebhookCreateRequest('acme', true, 'https://a.example', 'alerts', appSlug: 'app', environmentId: 'env-1', eventTypes: ['deploy.failed']))->serialise(),
        ];
        yield 'named OAuth client' => [
            ['clientId' => 'c', 'companySlug' => 'acme', 'profile' => 'p', 'scopes' => [], 'displayName' => 'Reader'],
            (new OAuthClientCreateRequest('c', 'acme', 'p', [], displayName: 'Reader'))->serialise(),
        ];
        yield 'GitHub authorize callback' => [['state' => 's', 'code' => 'c'], (new GitHubCallbackRequest('s', 'c'))->serialise()];
        yield 'GitHub install callback' => [['state' => 's', 'code' => 'c', 'installationId' => 7], (new GitHubCallbackRequest('s', 'c', 7))->serialise()];
        yield 'unnamed mobile key' => [[], (new MobileErrorKeyCreateRequest())->serialise()];

        $site = ['allowedOrigins' => [], 'companySlug' => 'acme', 'environment' => 'prod', 'ingestTarget' => ['resourceUuid' => 'r', 'scopeUuid' => 's'], 'name' => 'Docs'];
        $target = new SiteIngestTarget(resourceUuid: 'r', scopeUuid: 's');
        yield 'site' => [$site, (new SiteCreateRequest([], 'acme', 'prod', $target, 'Docs'))->serialise()];
        yield 'extended site' => [$site + ['identityMode' => 'extended'], (new SiteCreateRequest([], 'acme', 'prod', $target, 'Docs', identityMode: 'extended'))->serialise()];

        $campaign = new CampaignTestSelection('rev-1', []);
        $run = ['campaign' => $campaign->serialise(), 'id' => 'run-1', 'scheduledAt' => '2027-01-01T00:00:00Z'];
        yield 'segment campaign run' => [$run + ['audienceSegmentId' => 'seg-1'], (new CampaignRunScheduleRequest($campaign, 'run-1', '2027-01-01T00:00:00Z', audienceSegmentId: 'seg-1'))->serialise()];
        yield 'recipient campaign run' => [$run + ['recipients' => ['a']], (new CampaignRunScheduleRequest($campaign, 'run-1', '2027-01-01T00:00:00Z', recipients: ['a']))->serialise()];

        $plan = ['mode' => 'generated-data', 'dryRun' => true, 'execute' => false, 'approvedS3Prefixes' => ['p/']];
        yield 'cleanup plan' => [$plan, (new CleanupPlanCreateRequest('generated-data', true, false, ['p/']))->serialise()];
        yield 'explained cleanup plan' => [$plan + ['reason' => 'test data'], (new CleanupPlanCreateRequest('generated-data', true, false, ['p/'], reason: 'test data'))->serialise()];

        $filter = new RequestedFilter('site', 'eq', 's-1');
        yield 'preview query' => [
            ['template' => 't', 'metrics' => ['m'], 'countOnly' => true, 'filters' => [$filter->serialise()], 'from' => '2027-01-01', 'to' => '2027-01-31', 'maxRows' => 5],
            (new QueryHint('t', ['m'], countOnly: true, filters: [$filter], from: '2027-01-01', maxRows: 5, to: '2027-01-31'))->serialise(),
        ];
    }
}
