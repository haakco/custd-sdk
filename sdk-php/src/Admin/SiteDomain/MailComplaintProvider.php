<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** MailComplaintProvider names the feedback loop or mailbox provider that sent a complaint report. */
final class MailComplaintProvider
{
    public const YAHOO = 'yahoo';
    public const MICROSOFT_JMRP = 'microsoft_jmrp';
    public const OTHER = 'other';
}
