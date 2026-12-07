<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSAnswerStatus names the values of SiteDNSAnswer.status.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDNSAnswerStatus
{
    public const ANSWER = 'answer';
    public const NO_SUCH_NAME = 'no_such_name';
    public const NO_RECORDS = 'no_records';
    public const SERVER_FAILURE = 'server_failure';
    public const TIMEOUT = 'timeout';
}
