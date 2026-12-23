<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * OAuthClient creates, lists, rotates and retires the tenant's OAuth clients and changes their scopes
 * and roles.
 */
final class OAuthClient
{
    use ApiClient;
    use OAuthClientOperations;

    /**
     * The purpose of a credential that manages one existing Site's Site Insights domains. Pass it
     * as purposeProfile together with siteUuid to create().
     */
    public const PURPOSE_SITE_INSIGHTS = 'site_insights';

    /** The credential a hosting platform uses to sync protected domain names; only platform operators may create one. */
    public const PURPOSE_PROTECTED_DOMAINS = 'protected_domains';
}
