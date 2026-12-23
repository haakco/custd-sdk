<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SiteInsightsTaskStatus offers beside its fields. */
trait SiteInsightsTaskStatusHelpers
{
    public const TASK_SITE_CHECKS = 'site-checks';

    public const TASK_SITE_AUDITS = 'site-audits';

    public const TASK_SITE_SEARCH_IMPORTS = 'site-search-imports';

    public const TASK_SITE_WEB_DATA = 'site-web-data';

    public const TASK_SITE_WEB_GRAPH = 'site-web-graph';

    public const TASK_SITE_ACCESS_LOGS = 'site-access-logs';

    public const TASK_SITE_SEARCH_POOL = 'site-search-pool';
}
