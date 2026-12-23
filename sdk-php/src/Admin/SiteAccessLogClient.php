<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SiteDomain\AccessLogHourReplay;
use HaakCo\Custd\Admin\SiteDomain\AccessLogHourReplayRequest;

/**
 * SiteAccessLogClient reads a domain's traffic from its access logs and asks for an hour of logs
 * to be read again. It is reached through SiteDomainClient::accessLogs(). Days are UTC
 * YYYY-MM-DD; null leaves the range to the server. A system administrator names the tenant with
 * the company slug.
 */
final class SiteAccessLogClient
{
    use SiteAccessLogClientOperations;

    /** The problem code of the 400 returned unless hourStart starts a finished UTC hour of the last 28 days. */
    public const ACCESS_LOG_HOUR_INVALID_CODE = 'access_log_hour_invalid';

    public function __construct(private readonly ApiHttp $http)
    {
    }

    /**
     * Queue one finished UTC hour of access logs to be read again (202), for every domain. System
     * administrators only. A bad hour throws {@see self::ACCESS_LOG_HOUR_INVALID_CODE}.
     */
    public function replayAccessLogHour(\DateTimeInterface $hourStart): AccessLogHourReplay
    {
        $utc = \DateTimeImmutable::createFromInterface($hourStart)->setTimezone(new \DateTimeZone('UTC'));

        return AccessLogHourReplay::fromPayload($this->http->object(
            'POST',
            '/api/v1/admin/access-log-hours/replay',
            [],
            (new AccessLogHourReplayRequest($utc->format('Y-m-d\TH:i:s\Z')))->serialise(),
        ));
    }
}
