<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\Notification\AlertMemberList;
use HaakCo\Custd\Admin\Notification\TenantDestination;
use HaakCo\Custd\Admin\Notification\TenantDestinationRequest;
use HaakCo\Custd\Admin\Notification\NotificationDestinationEvent;

/**
 * NotificationClient keeps the tenant's notification webhooks and destinations and replays deliveries.
 */
final class NotificationClient
{
    use NotificationWebhookOperations;

    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** List the company members an email alert can be sent to, for tenant and Site alert destinations. */
    public function listAlertMembers(?string $companySlug = null): AlertMemberList
    {
        return AlertMemberList::fromPayload($this->http->object('GET', '/api/v1/notification-destinations/members', ['companySlug' => $companySlug], null));
    }

    /**
     * Get where one event is sent for the tenant.
     *
     * @param NotificationDestinationEvent::* $eventSlug
     */
    public function getDestination(string $eventSlug, ?string $companySlug = null): TenantDestination
    {
        return TenantDestination::fromPayload($this->http->object('GET', '/api/v1/notification-destinations/' . rawurlencode($eventSlug), ['companySlug' => $companySlug], null));
    }

    /**
     * Set where one event is sent for the tenant.
     *
     * @param NotificationDestinationEvent::* $eventSlug
     */
    public function putDestination(string $eventSlug, TenantDestinationRequest $request, ?string $companySlug = null): TenantDestination
    {
        return TenantDestination::fromPayload($this->http->object('PUT', '/api/v1/notification-destinations/' . rawurlencode($eventSlug), ['companySlug' => $companySlug], $request->serialise()));
    }
}
