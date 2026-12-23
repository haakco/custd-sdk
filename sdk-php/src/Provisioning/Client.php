<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

use HaakCo\Custd\Admin\ApiClient;

final class Client
{
    use ApiClient;
    use ClientOperations;

    /**
     * The producer scope template of a site-bound Site Insights credential. Custd creates a Site
     * for the credential, which then manages only that Site's domains through
     * CustdClient::adminSiteDomains(); revoking the producer removes the Site and its domains.
     */
    public const SCOPE_TEMPLATE_SITE_INSIGHTS = 'site-insights';

    /**
     * The same site-bound credential, also able to attest its Site's domains as verified with
     * SiteDomainClient::attest(). Custd mints it only for a broker that itself holds
     * site_domains.attest, which a Custd system administrator grants.
     */
    public const SCOPE_TEMPLATE_SITE_INSIGHTS_ATTESTING = 'site-insights-attesting';

    /**
     * A tenant-wide, read-only credential (site_insights.read) bound to no Site: it reads only the
     * next actions and the portfolio summary of every Site (SiteNextActionClient), as a hub shows them.
     */
    public const SCOPE_TEMPLATE_SITE_INSIGHTS_READ = 'site-insights-read';

    /** Read a tenant’s Site Insights AI settings and usage. */
    public const SCOPE_TEMPLATE_SITE_AI_READ = 'site-ai-read';

    /**
     * Write only hosting-email-delivery events into an owned data space, each verified with the keys
     * set by setProducerSigningKeys().
     */
    public const SCOPE_TEMPLATE_HOSTING_EMAIL_DELIVERY = 'hosting-email-delivery';

    /** The read-only credential a parent's panel reads one data space's reporting and Site Insights with. */
    public const SCOPE_TEMPLATE_HOSTING_PANEL_READ = 'hosting-panel-read';

    /** The renderer credential scoped to campaign.email.render in its owned tenant. */
    public const SCOPE_TEMPLATE_HOSTING_CAMPAIGN_RENDER = 'hosting-campaign-render';
}
