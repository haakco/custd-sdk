<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\SiteDomain\CreateSiteDomainRequest;
use HaakCo\Custd\Admin\SiteDomain\DNSExpectation;
use HaakCo\Custd\Admin\SiteDomain\SiteAlertDestinationRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteBrowserCollectorMode;
use HaakCo\Custd\Admin\SiteDomain\SiteBrowserCollectorRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteCheckMode;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSExpectationResult;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSExpectationsRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSMatch;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSRecordType;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainWatch;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainAddressKind;
use HaakCo\Custd\Admin\SiteDomain\UpdateSiteDomainSettingsRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainChecks;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainOwnership;
use HaakCo\Custd\Admin\SiteDomain\SiteChromeUx;
use HaakCo\Custd\Admin\SiteDomain\SiteExternalFindingInput;
use HaakCo\Custd\Admin\SiteDomain\SiteExternalFindingsSyncRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteFindingSeverity;
use HaakCo\Custd\Admin\SiteDomain\SiteFindingState;
use HaakCo\Custd\Admin\SiteDomain\DMARCDisposition;
use HaakCo\Custd\Admin\SiteDomain\DMARCSource;
use HaakCo\Custd\Admin\SiteDomain\MailComplaintProvider;
use HaakCo\Custd\Admin\SiteDomain\SiteDMARCReportRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteMailCheckKind;
use HaakCo\Custd\Admin\SiteDomain\SiteMailCheckResult;
use HaakCo\Custd\Admin\SiteDomain\SiteMailComplaintRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteMailSender;
use HaakCo\Custd\Admin\SiteDomain\SiteMailSendersRequest;
use HaakCo\Custd\Admin\SiteDomain\SitePostmasterReadingRequest;
use HaakCo\Custd\Admin\SiteDomain\SitePostmasterStatus;
use HaakCo\Custd\Admin\SiteDomain\SiteProbeSpec;
use HaakCo\Custd\Admin\SiteDomain\SiteRule;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchConnectionStatus;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchProvider;
use HaakCo\Custd\Admin\SiteDomain\SiteUptimeStatus;
use HaakCo\Custd\Admin\SiteDomain\SiteWarmPageCacheStatus;
use HaakCo\Custd\Admin\SiteDomainClient;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;
use HaakCo\Custd\Admin\SiteDomain\SiteProbeKind;

final class SiteDomainClientTest extends TestCase
{
    private const BASE = "http://localhost:8080/api/v1/site-domains";

    public function testDNSExpectationsSetReadAndClear(): void
    {
        $calls = [];
        $declared = ['host' => 'example.com', 'recordType' => 'MX', 'match' => 'exact', 'values' => ['10 mx.example.net']];
        $transport = static function (string $method, string $url, ?array $request) use (&$calls, $declared): array {
            $calls[] = [$method, $url, $request];
            $list = $request === ['expectations' => []] ? null : [[...$declared, 'result' => 'pending', 'observed' => null]];

            return ['status' => 200, 'body' => json_encode(['expectations' => $list], JSON_THROW_ON_ERROR)];
        };
        $domains = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))
            ->adminSiteDomains();
        $url = self::BASE . '/d-1/dns-expectations?companySlug=acme';
        $mx = new DNSExpectation('example.com', SiteDNSRecordType::MX, SiteDNSMatch::EXACT, ['10 mx.example.net']);

        $domains->setDNSExpectations('d-1', new SiteDNSExpectationsRequest([$mx]), 'acme');
        $result = $domains->listDNSExpectations('d-1', 'acme')->expectations[0];
        self::assertSame(SiteDNSExpectationResult::PENDING, $result->result);
        self::assertSame(['10 mx.example.net'], $result->values);
        self::assertSame([], $result->observed);
        self::assertNull($result->since);
        $cleared = $domains->setDNSExpectations('d-1', new SiteDNSExpectationsRequest([]), 'acme');
        self::assertSame([], $cleared->expectations);
        self::assertSame([
            ['PUT', $url, ['expectations' => [$declared]]],
            ['GET', $url, null],
            ['PUT', $url, ['expectations' => []]],
        ], $calls);
    }

    public function testMailSendersSetCheckAndClear(): void
    {
        $calls = [];
        $transport = static function (string $method, string $url, ?array $request) use (&$calls): array {
            $calls[] = [$method, $url, $request];
            $checks = [['kind' => 'blocklist-psbl', 'result' => 'unknown', 'detail' => 'No answer', 'lastResult' => 'passed']];
            $body = $method === 'GET' ? [
                'domainUuid' => 'd-1',
                'state' => 'completed',
                'senders' => [['address' => '192.0.2.1', 'name' => 'mail1.example.com']],
                'snapshot' => ['checkedAt' => '2026-12-08T09:00:00Z', 'subjects' => [
                    ['host' => 'mx.example.com', 'checks' => null],
                    ['host' => 'mail1.example.com', 'address' => '192.0.2.1', 'checks' => $checks],
                ]],
            ] : ['domainUuid' => 'd-1', 'state' => 'queued', 'senders' => null];

            return ['status' => $method === 'POST' ? 202 : 200, 'body' => json_encode($body, JSON_THROW_ON_ERROR)];
        };
        $domains = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))
            ->adminSiteDomains();
        $sender = new SiteMailSender('192.0.2.1', 'mail1.example.com');

        $queued = $domains->setMailSenders('d-1', new SiteMailSendersRequest([$sender]), 'acme');
        self::assertSame([], $queued->senders);
        self::assertNull($queued->snapshot);
        $read = $domains->getMailCheck('d-1', 'acme');
        self::assertEquals([$sender], $read->senders);
        self::assertNotNull($read->snapshot);
        [$server, $address] = $read->snapshot->subjects;
        self::assertNull($server->address);
        self::assertSame('192.0.2.1', $address->address);
        self::assertSame(SiteMailCheckKind::BLOCKLIST_PSBL, $address->checks[0]->kind);
        self::assertSame(SiteMailCheckResult::UNKNOWN, $address->checks[0]->result);
        self::assertSame(SiteMailCheckResult::PASSED, $address->checks[0]->lastResult);
        $domains->setMailSenders('d-1', new SiteMailSendersRequest([]), 'acme');
        $domains->requestMailCheck('d-1', 'acme');
        $check = self::BASE . '/d-1/mail-check?companySlug=acme';
        $senders = self::BASE . '/d-1/mail-senders?companySlug=acme';
        self::assertSame([
            ['PUT', $senders, ['senders' => [['address' => '192.0.2.1', 'name' => 'mail1.example.com']]]],
            ['GET', $check, null],
            ['PUT', $senders, ['senders' => []]],
            ['POST', $check, null],
        ], $calls);
    }

    public function testDMARCReportsAddAndRead(): void
    {
        $calls = [];
        $transport = static function (string $method, string $url, ?array $request) use (&$calls): array {
            $calls[] = [$method, $url, $request];
            $totals = ['messages' => 5, 'passed' => 4, 'quarantined' => 0, 'rejected' => 1];

            return ['status' => 200, 'body' => json_encode([
                'domainUuid' => 'd-1',
                'days' => [['date' => '2026-12-07', 'reports' => 1] + $totals],
                'sources' => [['address' => '192.0.2.1'] + $totals],
            ], JSON_THROW_ON_ERROR)];
        };
        $domains = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))
            ->adminSiteDomains();
        $source = new DMARCSource('192.0.2.1', 5, DMARCDisposition::NONE, false, true);
        $period = ['2026-12-07T00:00:00Z', '2026-12-08T00:00:00Z'];

        $report = new SiteDMARCReportRequest('google-1', 'example.com', 'google.com', $period[0], $period[1], [$source]);
        $domains->addDMARCReport('d-1', $report, 'acme');
        $read = $domains->getDMARCReports('d-1', 'acme');
        self::assertNull($read->lastReceivedAt);
        self::assertSame([1, 4], [$read->days[0]->rejected, $read->sources[0]->passed]);
        $url = self::BASE . '/d-1/dmarc-reports?companySlug=acme';
        self::assertSame([
            ['POST', $url, [
                'reportKey' => 'google-1',
                'policyDomain' => 'example.com',
                'reporter' => 'google.com',
                'periodStart' => $period[0],
                'periodEnd' => $period[1],
                'sources' => [[
                    'address' => '192.0.2.1',
                    'messages' => 5,
                    'disposition' => 'none',
                    'dkimAligned' => false,
                    'spfAligned' => true,
                ]],
            ]],
            ['GET', $url, null],
        ], $calls);
    }

    public function testMailComplaintsAddAndRead(): void
    {
        $calls = [];
        $transport = static function (string $method, string $url, ?array $request) use (&$calls): array {
            $calls[] = [$method, $url, $request];

            return ['status' => 200, 'body' => json_encode([
                'domainUuid' => 'd-1',
                'lastReceivedAt' => '2026-12-12T10:00:00Z',
                'totalIncidents' => 3,
                'days' => [['date' => '2026-12-12', 'reports' => 1, 'incidents' => 3]],
                'recent' => [[
                    'reportKey' => 'yahoo-1',
                    'provider' => 'yahoo',
                    'incidents' => 3,
                    'reportedDomains' => ['mail.example.com'],
                    'reportedAt' => '2026-12-12T09:30:00Z',
                    'receivedAt' => '2026-12-12T10:00:00Z',
                ]],
            ], JSON_THROW_ON_ERROR)];
        };
        $domains = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))
            ->adminSiteDomains();

        $report = new SiteMailComplaintRequest(
            'yahoo-1',
            MailComplaintProvider::YAHOO,
            3,
            ['mail.example.com'],
            '2026-12-12T09:30:00Z',
        );
        $domains->addMailComplaint('d-1', $report, 'acme');
        $read = $domains->getMailComplaints('d-1', 'acme');
        self::assertSame('2026-12-12T10:00:00Z', $read->lastReceivedAt);
        self::assertSame(3, $read->totalIncidents);
        self::assertSame([3, 'yahoo', ['mail.example.com']], [
            $read->days[0]->incidents,
            $read->recent[0]->provider,
            $read->recent[0]->reportedDomains,
        ]);
        $url = self::BASE . '/d-1/mail-complaints?companySlug=acme';
        self::assertSame([
            ['POST', $url, [
                'reportKey' => 'yahoo-1',
                'provider' => 'yahoo',
                'incidents' => 3,
                'reportedDomains' => ['mail.example.com'],
                'reportedAt' => '2026-12-12T09:30:00Z',
            ]],
            ['GET', $url, null],
        ], $calls);
    }

    public function testMailPostmasterAddAndRead(): void
    {
        $calls = [];
        $transport = static function (string $method, string $url, ?array $request) use (&$calls): array {
            $calls[] = [$method, $url, $request];

            return ['status' => 200, 'body' => json_encode([
                'domainUuid' => 'd-1',
                'status' => 'ok',
                'stale' => false,
                'lastPolledAt' => '2026-12-12T10:00:00Z',
                'latestMetricDate' => '2026-12-11',
                'latestSpamRate' => 0.002,
                'days' => [[
                    'date' => '2026-12-11',
                    'status' => 'ok',
                    'spamRate' => 0.002,
                    'polledAt' => '2026-12-12T10:00:00Z',
                ]],
            ], JSON_THROW_ON_ERROR)];
        };
        $domains = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))
            ->adminSiteDomains();

        $reading = new SitePostmasterReadingRequest(
            '2026-12-11',
            SitePostmasterStatus::OK,
            '2026-12-12T10:00:00Z',
            0.002,
        );
        $domains->addMailPostmasterReading('d-1', $reading, 'acme');
        $read = $domains->getMailPostmaster('d-1', 'acme');
        self::assertSame('ok', $read->status);
        self::assertFalse($read->stale);
        self::assertSame(0.002, $read->latestSpamRate);
        self::assertSame('2026-12-11', $read->days[0]->date);
        $url = self::BASE . '/d-1/mail-postmaster?companySlug=acme';
        self::assertSame([
            ['POST', $url, [
                'metricDate' => '2026-12-11',
                'status' => 'ok',
                'polledAt' => '2026-12-12T10:00:00Z',
                'spamRate' => 0.002,
            ]],
            ['GET', $url, null],
        ], $calls);
    }

    public function testSyncExternalFindings(): void
    {
        $calls = [];
        $transport = static function (string $method, string $url, ?array $request) use (&$calls): array {
            $calls[] = [$method, $url, $request];
            $empty = ($request['findings'] ?? []) === [];

            return ['status' => 200, 'body' => json_encode([
                'reporter' => 'awthy',
                'activeCount' => $empty ? 0 : 1,
                'openedCount' => $empty ? 0 : 1,
                'fixedCount' => $empty ? 1 : 0,
                'syncedAt' => $empty ? '2026-12-11T20:05:00Z' : '2026-12-11T20:00:00Z',
            ], JSON_THROW_ON_ERROR)];
        };
        $domains = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))
            ->adminSiteDomains();

        $finding = new SiteExternalFindingInput(
            rule: 'awthy.weak-2fa',
            url: 'https://www.example.com/wp-login.php',
            severity: SiteFindingSeverity::HIGH,
            title: 'Admin accounts without 2FA',
            evidence: '2 administrator accounts lack 2FA',
            fix: 'Require 2FA for administrators',
            source: 'awthy',
        );

        $synced = $domains->syncExternalFindings('d/1', new SiteExternalFindingsSyncRequest('awthy', [$finding]));
        self::assertSame('awthy', $synced->reporter);
        self::assertSame(1, $synced->activeCount);
        self::assertSame(1, $synced->openedCount);
        self::assertSame(0, $synced->fixedCount);
        self::assertSame('2026-12-11T20:00:00Z', $synced->syncedAt);

        $cleared = $domains->syncExternalFindings('d/1', new SiteExternalFindingsSyncRequest('awthy', []), 'acme');
        self::assertSame(0, $cleared->activeCount);
        self::assertSame(1, $cleared->fixedCount);

        $url = self::BASE . '/d%2F1/external-findings';
        self::assertSame([
            ['PUT', $url, [
                'reporter' => 'awthy',
                'findings' => [[
                    'rule' => 'awthy.weak-2fa',
                    'url' => 'https://www.example.com/wp-login.php',
                    'severity' => 'high',
                    'title' => 'Admin accounts without 2FA',
                    'evidence' => '2 administrator accounts lack 2FA',
                    'fix' => 'Require 2FA for administrators',
                    'source' => 'awthy',
                ]],
            ]],
            ['PUT', $url . '?companySlug=acme', [
                'reporter' => 'awthy',
                'findings' => [],
            ]],
        ], $calls);
    }

    public function testWatchIsSentOnlyWhenNamed(): void
    {
        self::assertSame(
            ['host' => 'mail.example.com', 'watch' => 'records'],
            CreateSiteDomainRequest::forOwnSite('mail.example.com', SiteDomainWatch::RECORDS)->serialise(),
        );
        self::assertSame(
            ['host' => 'example.com', 'siteUuid' => 's-1'],
            (new CreateSiteDomainRequest('s-1', 'example.com'))->serialise(),
        );
    }

    public function testNetworkProbeSettingsResultsAndClear(): void
    {
        $calls = [];
        $address = '192.0.2.1';
        $tcp = new SiteProbeSpec(SiteProbeKind::TCP, 443);
        $transport = static function (string $method, string $url, ?array $request) use (&$calls, $address): array {
            $calls[] = [$method, $url, $request];
            $probes = $request === ['probes' => []] ? [] : [[
                'kind' => 'tcp',
                'port' => 443,
                'status' => 'down',
                'detail' => ['resolvedIp' => $address],
            ]];

            return ['status' => 200, 'body' => json_encode(['probes' => $probes], JSON_THROW_ON_ERROR)];
        };
        $domains = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))
            ->adminSiteDomains();
        $url = self::BASE . '/d-1/probes?companySlug=acme';

        $domains->setProbes('d-1', [$tcp], 'acme');
        $result = $domains->listProbes('d-1', 'acme')->probes[0];
        self::assertNotNull($result->detail);
        self::assertSame(443, $result->port);
        self::assertSame($address, $result->detail->resolvedIp);
        self::assertSame([], $domains->setProbes('d-1', [], 'acme')->probes);
        self::assertSame([
            ['PUT', $url, ['probes' => [['kind' => 'tcp', 'port' => 443]]]],
            ['GET', $url, null],
            ['PUT', $url, ['probes' => []]],
        ], $calls);
    }

    public function testInstructionsWithoutACompanyDomainHaveNoRecord(): void
    {
        $fixture = json_decode((string) file_get_contents(__DIR__ . '/../../contract-fixtures/site-insights.json'));
        self::assertInstanceOf(\stdClass::class, $fixture);

        $ownership = SiteDomainOwnership::fromPayload($fixture->domain->ownership);
        self::assertNull($ownership->instructions->dnsRecordName);
        self::assertNull($ownership->instructions->dnsRecordDomain);
        self::assertNull($ownership->companyDomainUuid);
        self::assertSame('https://example.com/.well-known/custd-verification.txt', $ownership->instructions->fileUrl);
    }

    public function testRegistrationWithUnknownExpiryKeepsRegistryEvidence(): void
    {
        $fixture = json_decode((string) file_get_contents(__DIR__ . '/../../contract-fixtures/site-insights.json'));
        self::assertInstanceOf(\stdClass::class, $fixture);
        $checks = $fixture->domain->checks;
        $checks->registration = (object) [
            'domain' => 'example.com',
            'source' => 'rdap.example.com',
            'readAt' => '2026-11-20T07:00:00Z',
        ];

        $registration = SiteDomainChecks::fromPayload($checks)->registration;
        self::assertNotNull($registration);
        self::assertSame('rdap.example.com', $registration->source);
        self::assertSame('2026-11-20T07:00:00Z', $registration->readAt);
        self::assertNull($registration->expiresAt);
    }

    public function testChromeUxKeepsZeroSeparateFromMissingMetrics(): void
    {
        $fieldData = SiteChromeUx::fromPayload((object) [
            "checkedAt" => "2026-11-20T07:00:00Z",
            "observation" => (object) [
                "firstDate" => "2026-10-21T00:00:00Z",
                "lastDate" => "2026-11-17T00:00:00Z",
                "cls" => 0,
            ],
        ]);

        self::assertNotNull($fieldData->observation);
        self::assertSame(0.0, $fieldData->observation->cls);
        self::assertNull($fieldData->observation->inpMs);
        self::assertNull(SiteChromeUx::fromPayload((object) ["checkedAt" => $fieldData->checkedAt])->observation);
    }

    public function testOperationsSendTheirRoutesAndCompanySlug(): void
    {
        $calls = [];
        $domains = $this->client($calls)->adminSiteDomains();

        $domains->create(new CreateSiteDomainRequest("s-1", "www.example.com"), "acme");
        $domains->list("s-1", "acme");
        $domains->get("d-1");
        $domains->verify("d-1", "acme");
        $domains->requestAudit("d-1", "acme");
        $domains->listFindings("d-1", SiteFindingState::ALL, "acme");
        $domains->delete("d-1", "acme");

        self::assertSame(["host" => "www.example.com", "siteUuid" => "s-1"], $calls[0]["body"]);
        self::assertSame(
            [
                "POST " . self::BASE . "?companySlug=acme",
                "GET " . self::BASE . "?siteUuid=s-1&companySlug=acme",
                "GET " . self::BASE . "/d-1",
                "POST " . self::BASE . "/d-1/verify?companySlug=acme",
                "POST " . self::BASE . "/d-1/audit?companySlug=acme",
                "GET " . self::BASE . "/d-1/findings?state=all&companySlug=acme",
                "DELETE " . self::BASE . "/d-1?companySlug=acme",
            ],
            array_map(fn (array $call): string => $call["method"] . " " . $call["url"], $calls),
        );
    }

    /** A site-bound credential names no Site: the request carries none and Custd uses its own. */
    public function testSiteBoundCredentialOmitsItsSite(): void
    {
        $calls = [];
        $domains = $this->client($calls)->adminSiteDomains();

        $domains->create(CreateSiteDomainRequest::forOwnSite("shop.example.com"));
        $domains->list();

        self::assertSame(["host" => "shop.example.com"], $calls[0]["body"]);
        self::assertSame("GET " . self::BASE, $calls[1]["method"] . " " . $calls[1]["url"]);
    }

    public function testBrowserCollectorConvergesWithTheSiteCredential(): void
    {
        $calls = [];
        $domains = $this->client($calls)->adminSiteDomains();
        $enabled = $domains->convergeBrowserCollector("d-1", SiteBrowserCollectorRequest::enable("production"));
        $disabled = $domains->convergeBrowserCollector("d-1", SiteBrowserCollectorRequest::disable());

        self::assertSame(
            [
                ["method" => "PUT", "url" => self::BASE . "/d-1/browser-collector", "body" => ["mode" => "enabled", "environment" => "production"]],
                ["method" => "PUT", "url" => self::BASE . "/d-1/browser-collector", "body" => ["mode" => "disabled"]],
            ],
            $calls,
        );
        self::assertSame("s-1", $enabled->siteUuid);
        self::assertSame(SiteBrowserCollectorMode::ENABLED, $enabled->mode);
        self::assertSame("site_pk_example", $enabled->browserKey);
        self::assertSame("production", $enabled->environment);
        self::assertSame("https://www.example.com", $enabled->allowedOrigin);
        self::assertSame(SiteBrowserCollectorMode::DISABLED, $disabled->mode);
        self::assertNull($disabled->browserKey);
    }

    /** A reseller names the member who gets one Site's alerts, and clears it again with an empty list. */
    public function testSiteAlertDestinationRoutes(): void
    {
        $calls = [];
        $domains = $this->client($calls)->adminSiteDomains();

        $domains->setAlertDestination("s-1", new SiteAlertDestinationRequest(["u-1"]));
        $domains->setAlertDestination(null, new SiteAlertDestinationRequest());
        $domains->getAlertDestination();

        self::assertSame(["memberUuids" => ["u-1"]], $calls[0]["body"]);
        self::assertSame(["memberUuids" => []], $calls[1]["body"]);
        self::assertSame(
            [
                "PUT " . self::BASE . "/alert-destination?siteUuid=s-1",
                "PUT " . self::BASE . "/alert-destination",
                "GET " . self::BASE . "/alert-destination",
            ],
            array_map(fn (array $call): string => $call["method"] . " " . $call["url"], $calls),
        );
    }

    /** A client reads the search account, connects Bing with its key, reads numbers and disconnects Google. */
    public function testSiteSearchRoutesAndDecode(): void
    {
        $calls = [];
        $domains = $this->client($calls)->adminSiteDomains();

        $account = $domains->getSearchAccount();
        $performance = $domains->getSearchPerformance("d-1", 7, "acme");
        $connection = $domains->connectSearch(
            "d-1",
            SiteSearchProvider::BING,
            "https://www.example.com/",
            "bing-api-key-0123456789",
        );
        $domains->connectSearch("d-1", SiteSearchProvider::GOOGLE, "sc-domain:example.com");
        $domains->disconnectSearch("d-1", SiteSearchProvider::GOOGLE);

        self::assertTrue($account->googleConfigured);
        self::assertFalse($account->bingConfigured);
        self::assertSame("custd@project.iam.gserviceaccount.com", $account->googleServiceAccountEmail);
        self::assertSame(SiteSearchConnectionStatus::ACTIVE, $performance->connections[0]->status);
        self::assertSame(42, $performance->sources[0]->totals->clicks);
        self::assertSame(8.4, $performance->sources[0]->totals->position);
        self::assertNull($performance->topPages[0]->totals->position);
        self::assertSame("example shop", $performance->topQueries[0]->key);
        self::assertSame(SiteSearchConnectionStatus::PENDING, $connection->status);
        self::assertSame(
            ["property" => "https://www.example.com/", "apiKey" => "bing-api-key-0123456789"],
            $calls[2]["body"],
        );
        self::assertSame(["property" => "sc-domain:example.com"], $calls[3]["body"]);
        self::assertSame(
            [
                "GET " . self::BASE . "/search-account",
                "GET " . self::BASE . "/d-1/search?days=7&companySlug=acme",
                "PUT " . self::BASE . "/d-1/search/bing",
                "PUT " . self::BASE . "/d-1/search/google",
                "DELETE " . self::BASE . "/d-1/search/google",
            ],
            array_map(fn (array $call): string => $call["method"] . " " . $call["url"], $calls),
        );
    }

    /** Attestation is a site-bound call: it names neither a Site nor a company and returns the domain. */
    public function testAttestationRoutesAndDecode(): void
    {
        $calls = [];
        $domains = $this->client($calls)->adminSiteDomains();

        $attested = $domains->attest("d-1");
        $domains->unattest("d-1");

        self::assertSame(
            ["POST " . self::BASE . "/d-1/attestation", "DELETE " . self::BASE . "/d-1/attestation"],
            array_map(fn (array $call): string => $call["method"] . " " . $call["url"], $calls),
        );
        self::assertSame("attested", $attested->ownership->verifiedBy);
        self::assertSame("hosting-site-1", $attested->ownership->attestation?->clientId);
        self::assertSame("2026-11-12T09:00:00Z", $attested->ownership->attestation->attestedAt);
    }

    public function testResponsesDecodeIntoTypedDtos(): void
    {
        $calls = [];
        $domains = $this->client($calls)->adminSiteDomains();

        $domain = $domains->list("s-1")->domains[0];
        self::assertTrue($domain->ownership->verified);
        self::assertSame("dns", $domain->ownership->verifiedBy);
        self::assertSame("custd-domain-verification=tok", $domain->ownership->instructions->dnsRecordValue);
        self::assertSame("example.com", $domain->ownership->instructions->dnsRecordDomain);
        self::assertSame("cd-1", $domain->ownership->companyDomainUuid);
        self::assertSame("example.com", $domain->ownership->companyDomain);
        self::assertNull($domain->audit->requestedAt);
        self::assertSame(1, $domain->audit->lastSummary?->high);

        $finding = $domains->listFindings("d-1")->findings[0];
        self::assertSame(self::BASE . "/d-1/findings", $calls[1]["url"]);
        self::assertSame("high", $finding->severity);
        self::assertFalse($finding->history->fixed);
        self::assertNull($finding->history->fixedAt);
    }

    public function testCheckModeAndIncidentsSendTheirRoutesAndDecode(): void
    {
        $calls = [];
        $domains = $this->client($calls)->adminSiteDomains();

        $domain = $domains->setCheckMode("d-1", SiteCheckMode::PAUSED, "acme");
        self::assertSame(["mode" => "paused"], $calls[0]["body"]);
        self::assertSame(SiteCheckMode::WARM, $domain->checks->mode);
        self::assertSame(SiteUptimeStatus::DOWN, $domain->checks->uptime->status);
        self::assertSame(820, $domain->checks->warming->unwarmedResponseMs);
        self::assertNull($domain->checks->warming->warmedResponseMs);
        self::assertSame(0, $domain->checks->warming->cachedResponseMs);
        self::assertNull($domain->checks->warming->uncachedResponseMs);
        [$pricing, $account] = $domain->checks->warming->pages;
        self::assertSame(SiteWarmPageCacheStatus::HIT, $pricing->cacheStatus);
        self::assertTrue($account->stopped);
        self::assertSame("HTTP 403", $account->lastFailure);
        self::assertSame(2, $domain->checks->openIncident?->failedChecks);

        $updated = $domains->updateSettings(
            "d-1",
            new UpdateSiteDomainSettingsRequest(SiteDomainWatch::UPTIME, SiteDomainAddressKind::TEMPORARY),
            "acme",
        );
        self::assertSame(["watch" => "uptime", "addressKind" => "temporary"], $calls[1]["body"]);
        self::assertSame("d-1", $updated->domainUuid);

        $incident = $domains->listIncidents("d-1")->incidents[0];
        self::assertSame("2026-11-12T10:20:00Z", $incident->resolvedAt);
        self::assertSame(
            [
                "PUT " . self::BASE . "/d-1/checks?companySlug=acme",
                "PUT " . self::BASE . "/d-1/settings?companySlug=acme",
                "GET " . self::BASE . "/d-1/incidents",
            ],
            array_map(fn (array $call): string => $call["method"] . " " . $call["url"], $calls),
        );
    }

    public function testSiteRuleNamesEveryCatalogueRuleAndTheFixtureFindings(): void
    {
        $rules = (new \ReflectionClass(SiteRule::class))->getConstants();
        self::assertCount(133, $rules);
        $fixture = json_decode(
            (string) file_get_contents(__DIR__ . "/../../contract-fixtures/site-insights.json"),
            true,
            flags: JSON_THROW_ON_ERROR,
        );
        foreach ($fixture["findingList"]["findings"] as $finding) {
            self::assertContains($finding["rule"], $rules);
        }
    }

    public function testAuditOfUnverifiedDomainThrowsTypedProblem(): void
    {
        $transport = fn (): array => ["status" => 409, "body" => json_encode([
            "title" => "Conflict",
            "status" => 409,
            "detail" => "site domain: verify the domain before asking for an audit",
            "code" => SiteDomainClient::NOT_VERIFIED_CODE,
        ], JSON_THROW_ON_ERROR)];
        $client = new CustdClient("http://localhost:8080", "token", ["admin_http_client" => $transport]);

        try {
            $client->adminSiteDomains()->requestAudit("d-1");
            self::fail("expected the unverified audit to be refused");
        } catch (AdminProblemException $error) {
            self::assertSame(409, $error->status);
            self::assertSame(SiteDomainClient::NOT_VERIFIED_CODE, $error->problem->code);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function domain(): array
    {
        return [
            "domainUuid" => "d-1",
            "siteUuid" => "s-1",
            "host" => "www.example.com",
            "previousUrls" => ["https://old.example.com/"],
            "ownership" => [
                "verified" => true,
                "verifiedAt" => "2026-11-10T08:00:00Z",
                "verifiedBy" => "dns",
                "companyDomainUuid" => "cd-1",
                "companyDomain" => "example.com",
                "instructions" => [
                    "dnsRecordName" => "_custd-challenge.example.com",
                    "dnsRecordValue" => "custd-domain-verification=tok",
                    "dnsRecordDomain" => "example.com",
                    "fileUrl" => "https://www.example.com/.well-known/custd-verification.txt",
                    "fileContent" => "tok",
                ],
            ],
            "audit" => [
                "lastAuditedAt" => "2026-11-11T08:00:00Z",
                "lastSummary" => [
                    "high" => 1, "medium" => 2, "low" => 0, "info" => 3,
                    "pagesChecked" => 4, "requests" => 9, "truncated" => false,
                ],
            ],
            "checks" => [
                "mode" => "warm",
                "uptime" => [
                    "status" => "down", "statusCode" => 503, "responseMs" => 120,
                    "lastFailure" => "HTTP 503", "consecutiveFailures" => 2,
                ],
                "tls" => ["validTo" => "2027-01-30T00:00:00Z", "issuer" => "R11"],
                "warming" => [
                    "unwarmedResponseMs" => 820, "cachedResponseMs" => 0,
                    "pages" => [
                        ["url" => "https://www.example.com/pricing", "stopped" => false, "cacheStatus" => "hit"],
                        ["url" => "https://www.example.com/account", "stopped" => true, "lastFailure" => "HTTP 403"],
                    ],
                ],
                "openIncident" => $this->incident(null),
            ],
            "createdAt" => "2026-11-09T08:00:00Z",
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function attestedDomain(): array
    {
        $domain = $this->domain();
        $domain["ownership"]["verifiedBy"] = "attested";
        $domain["ownership"]["attestation"] = ["clientId" => "hosting-site-1", "attestedAt" => "2026-11-12T09:00:00Z"];

        return $domain;
    }

    /**
     * @return array<string, mixed>
     */
    private function incident(?string $resolvedAt): array
    {
        $incident = [
            "incidentUuid" => "i-1",
            "startedAt" => "2026-11-12T10:00:00Z",
            "openedAt" => "2026-11-12T10:05:00Z",
            "cause" => "HTTP 503",
            "failedChecks" => 2,
        ];

        return $resolvedAt === null ? $incident : $incident + ["resolvedAt" => $resolvedAt];
    }

    /**
     * @return array<string, mixed>
     */
    private function finding(): array
    {
        return [
            "findingUuid" => "f-1",
            "rule" => "tls.expiring",
            "severity" => "high",
            "title" => "Certificate expires soon",
            "url" => "https://www.example.com/",
            "evidence" => "9 days",
            "fix" => "Renew it",
            "source" => "tls",
            "remedy" => ["kind" => "server", "element" => "the TLS certificate"],
            "history" => [
                "firstSeenAt" => "2026-11-10T08:00:00Z",
                "lastSeenAt" => "2026-11-11T08:00:00Z",
                "fixed" => false,
            ],
        ];
    }

    /** @return array<string, mixed> */
    private function searchPerformance(): array
    {
        $connection = ["provider" => "google", "property" => "sc-domain:example.com", "status" => "active"];
        $totals = ["clicks" => 42, "impressions" => 1200, "ctr" => 0.035, "position" => 8.4];
        $source = ["provider" => "google", "source" => "Google Search Console", "granularity" => "daily",
            "from" => "2026-11-04", "to" => "2026-11-10", "days" => 7, "totals" => $totals];

        return [
            "domainUuid" => "d-1",
            "days" => 7,
            "connections" => [$connection],
            "sources" => [$source],
            "topPages" => [["provider" => "google", "key" => "https://www.example.com/",
                "totals" => ["clicks" => 30, "impressions" => 800, "ctr" => 0.0375]]],
            "topQueries" => [["provider" => "google", "key" => "example shop", "totals" => $totals]],
        ];
    }

    /**
     * client answers each route with the shape that route returns.
     *
     * @param array<int, array<string, mixed>> $calls
     */
    private function client(array &$calls): CustdClient
    {
        $domain = $this->domain();
        $finding = $this->finding();
        $incident = $this->incident("2026-11-12T10:20:00Z");
        $transport = function (string $method, string $url, ?array $body) use (&$calls, $domain, $finding, $incident): array {
            $calls[] = compact("method", "url", "body");
            $path = (string) parse_url($url, PHP_URL_PATH);
            if ($method === "DELETE" && ! str_ends_with($path, "/attestation")) {
                return ["status" => 204, "body" => ""];
            }
            $payload = match (true) {
                str_ends_with($path, "/attestation") => $this->attestedDomain(),
                str_ends_with($path, "/browser-collector") => ($body["mode"] ?? null) === "enabled"
                    ? ["siteUuid" => "s-1", "mode" => "enabled", "browserKey" => "site_pk_example", "environment" => "production", "allowedOrigin" => "https://www.example.com"]
                    : ["siteUuid" => "s-1", "mode" => "disabled"],
                str_ends_with($path, "/alert-destination") => ["siteUuid" => "s-1"],
                str_ends_with($path, "/search-account") => [
                    "googleConfigured" => true,
                    "googleServiceAccountEmail" => "custd@project.iam.gserviceaccount.com",
                    "bingConfigured" => false,
                ],
                str_ends_with($path, "/search") => $this->searchPerformance(),
                str_contains($path, "/search/") => ["provider" => "bing", "property" => "https://www.example.com/", "status" => "pending"],
                str_ends_with($path, "/findings") => ["findings" => [$finding]],
                str_ends_with($path, "/incidents") => ["incidents" => [$incident]],
                $method === "GET" && str_ends_with($path, "/site-domains") => ["domains" => [$domain]],
                default => $domain,
            };

            return ["status" => 200, "body" => json_encode($payload, JSON_THROW_ON_ERROR)];
        };

        return new CustdClient("http://localhost:8080", "token", ["admin_http_client" => $transport]);
    }
}
