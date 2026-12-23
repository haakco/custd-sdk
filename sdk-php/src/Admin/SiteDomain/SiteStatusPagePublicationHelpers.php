<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SiteStatusPagePublication offers beside its fields. */
trait SiteStatusPagePublicationHelpers
{
    /**
     * The link customers open, on the Custd panel origin (https://custd.com in production). The key
     * stays in the fragment, so it is never sent to a server or written to an access log.
     */
    public function publicUrl(string $panelOrigin): string
    {
        return rtrim($panelOrigin, '/') . '/status-page#' . $this->publicKey;
    }
}
