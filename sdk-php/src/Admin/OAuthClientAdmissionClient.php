<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * OAuthClientAdmissionClient reviews, approves and revokes the OAuth client admissions awaiting a tenant
 * administrator.
 */
final class OAuthClientAdmissionClient
{
    use ApiClient;
    use OAuthClientAdmissionClientOperations;
}
