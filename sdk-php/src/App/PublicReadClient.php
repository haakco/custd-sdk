<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\ApiHttp;
use HaakCo\Custd\Admin\Http;
use HaakCo\Custd\Admin\SiteDomain\PrivateUptimeReport;
use HaakCo\Custd\Admin\SiteDomain\PrivateUptimeWork;
use HaakCo\Custd\Admin\SiteDomain\SiteAIOwnerHandoff;
use HaakCo\Custd\Admin\SiteDomain\SiteHeartbeatReceipt;
use HaakCo\Custd\Admin\SiteDomain\SiteHeartbeatReport;

/**
 * PublicReadClient sends the Custd routes that take no client credential: a hosted app's discovery
 * document, a Site's browser configuration, a shared site report (its share token is the only
 * authority), a published status page and its email subscriptions, the auth-domain monitoring inventory
 * (its monitoring key is the credential), a job or private-network monitor's reports (the monitor's write
 * token is the credential), a mobile app's error reports (its mobile key is the credential) and the redemption of
 * an AI settings owner handoff.
 */
final class PublicReadClient
{
    use PublicReadClientOperations;

    private const HEARTBEAT_REPORTS = '/api/v1/site-heartbeat-reports/';
    private const PRIVATE_UPTIME_REPORTS = '/api/v1/site-private-uptime-reports/';

    private readonly ApiHttp $http;

    /** @var callable|null */
    private $transport;

    public function __construct(private readonly string $apiBaseUrl, ?callable $transport = null)
    {
        $this->http = new ApiHttp($apiBaseUrl, '', $transport);
        $this->transport = $transport;
    }

    /**
     * Report one scheduled job run with the heartbeat monitor's report path and write token, and return the
     * first accepted receipt for that run.
     */
    public function submitSiteHeartbeat(string $reportPath, #[\SensitiveParameter] string $writeToken, SiteHeartbeatReport $report): SiteHeartbeatReceipt
    {
        $path = self::monitorPath($reportPath, self::HEARTBEAT_REPORTS, $writeToken);

        return SiteHeartbeatReceipt::fromPayload($this->monitor($writeToken)->object('POST', $path, [], $report->serialise()));
    }

    /** Report one check a private-network probe ran, with the monitor's report path and write token. */
    public function submitPrivateUptime(string $reportPath, #[\SensitiveParameter] string $writeToken, PrivateUptimeReport $report): void
    {
        $path = self::monitorPath($reportPath, self::PRIVATE_UPTIME_REPORTS, $writeToken);
        $this->monitor($writeToken)->none('POST', $path, [], $report->serialise());
    }

    /** Read whether the private-network monitor has a check waiting, with its report path and write token. */
    public function getPrivateUptimeWork(string $reportPath, #[\SensitiveParameter] string $writeToken): PrivateUptimeWork
    {
        $path = self::monitorPath($reportPath, self::PRIVATE_UPTIME_REPORTS, $writeToken);

        return PrivateUptimeWork::fromPayload($this->monitor($writeToken)->object('GET', $path));
    }

    /**
     * Open an AI settings owner session from a handoff a broker issued. $hubOrigin is the broker's registered
     * hub origin the handoff was issued for; the code is posted as the browser form the route expects.
     */
    public function redeemSiteAIOwnerHandoff(SiteAIOwnerHandoff $handoff, string $hubOrigin): SiteAIOwnerSession
    {
        $origin = SiteAIOwnerSession::originOf($handoff->redeemUrl);
        if ($handoff->code === '' || trim($hubOrigin) === '') {
            throw new \InvalidArgumentException('custd: an AI owner handoff needs its code and the hub origin');
        }
        $session = new ApiHttp($origin, '', $this->transport);
        $answer = $session->exchange('POST', SiteAIOwnerSession::PATH . '/redeem', http_build_query(['code' => $handoff->code]), [
            'Content-Type' => 'application/x-www-form-urlencoded', 'Origin' => $hubOrigin,
        ]);
        if ($answer['status'] !== 303) {
            Http::successBody($answer);
            throw new \UnexpectedValueException("custd: the AI owner redeem answered HTTP {$answer['status']}, not 303");
        }

        return new SiteAIOwnerSession($session, $origin, SiteAIOwnerSession::handleFrom($answer['headers']));
    }

    /**
     * Resume an owner session opened on an earlier request from its origin and handle, and the binding its
     * last settings read returned (empty reads it again before the first write).
     */
    public function resumeSiteAIOwnerSession(string $origin, #[\SensitiveParameter] string $handle, string $binding = ''): SiteAIOwnerSession
    {
        $origin = SiteAIOwnerSession::checkedOrigin($origin);
        if ($handle === '') {
            throw new \InvalidArgumentException('custd: an AI owner session needs its handle');
        }

        return new SiteAIOwnerSession(new ApiHttp($origin, '', $this->transport), $origin, $handle, $binding);
    }

    /** Refuses a value that is not a mobile error key, so no other credential is sent in its place. */
    private static function assertMobileKey(#[\SensitiveParameter] string $mobileKey): void
    {
        if (preg_match('/^site_mk_[A-Za-z0-9_-]{32,128}$/D', $mobileKey) !== 1) {
            throw new \InvalidArgumentException('custd: a mobile error report needs a site_mk_ mobile error key');
        }
    }

    /** The transport that signs in with a monitor's write token. */
    private function monitor(string $writeToken): ApiHttp
    {
        return new ApiHttp($this->apiBaseUrl, $writeToken, $this->transport);
    }

    /**
     * The monitor's own report path, checked against its route so a stored path cannot send the write token
     * anywhere else.
     */
    private static function monitorPath(string $reportPath, string $prefix, string $writeToken): string
    {
        $segments = str_starts_with($reportPath, $prefix) ? explode('/', substr($reportPath, strlen($prefix))) : [];
        $valid = count($segments) === 2 && preg_match('/^[A-Za-z0-9_-]+$/', $segments[0]) === 1
            && preg_match('/^[A-Za-z0-9-]+$/', $segments[1]) === 1;
        if (!$valid || strlen($writeToken) !== 64) {
            throw new \InvalidArgumentException("custd: a monitor report needs its {$prefix}<tenant>/<monitor> path and 64-character write token");
        }

        return $reportPath;
    }
}
