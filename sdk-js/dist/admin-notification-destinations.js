/**
 * Where each tenant notification event is delivered: by email to chosen company members, or to the tenant's
 * webhook or Slack subscriptions.
 */
export class NotificationDestinationAdminClient {
    constructor(request) {
        this.request = request;
    }
    /** Lists the company members an email alert can be sent to, for tenant and Site alert destinations. */
    members(companySlug) {
        return this.request("GET", destinationPath("members", companySlug));
    }
    get(eventSlug, companySlug) {
        return this.request("GET", destinationPath(eventSlug, companySlug));
    }
    put(eventSlug, body, companySlug) {
        return this.request("PUT", destinationPath(eventSlug, companySlug), body);
    }
}
function destinationPath(eventSlug, companySlug) {
    const path = `/notification-destinations/${encodeURIComponent(eventSlug)}`;
    return companySlug ? `${path}?companySlug=${encodeURIComponent(companySlug)}` : path;
}
