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

    /**
     * The purpose of a credential that can only send the telemetry of one existing Site. Pass it as purposeProfile
     * together with siteUuid to create(). Custd takes the Site from the credential, so the telemetry need not name one.
     */
    public const PURPOSE_TELEMETRY = 'telemetry';

    /** The credential a hosting platform uses to sync protected domain names; only platform operators may create one. */
    public const PURPOSE_PROTECTED_DOMAINS = 'protected_domains';
}
