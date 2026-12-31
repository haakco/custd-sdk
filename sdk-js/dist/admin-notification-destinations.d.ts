import { type ApiRequester, type RequestOptions } from "./request.js";
import type { AlertMember } from "./shared-types.js";
/** Alert member list. */
export type AlertMemberList = {
    members: AlertMember[];
};
/** Event slug. */
export type NotificationDestinationEvent = "error_issue_alert" | "site_finding_opened" | "site_incident" | "site_ai_allowance" | "storage_alert_triggered" | "app_schedule_incident" | "sqlite_backup_alert" | "telemetry_alert";
/** Tenant destination. */
export type NotificationDestination = {
    eventSlug: NotificationEventSlug;
    channel: NotificationChannel;
    recipients: AlertMember[];
    enabled: boolean;
    configured: boolean;
};
/** Tenant destination channel. */
export type NotificationChannel = "email" | "webhook" | "slack";
/** Tenant destination event slug. */
export type NotificationEventSlug = "email_relay_test_send" | "identity_verify_email" | "identity_reset_password" | "user_welcome" | "application_invitation" | "error_issue_alert" | "site_finding_opened" | "site_incident" | "site_ai_allowance" | "site_weekly_digest" | "site_status_page_confirm" | "site_status_page_update" | "storage_alert_triggered" | "app_schedule_incident" | "sqlite_backup_alert" | "telemetry_alert";
/** Tenant destination request. */
export type NotificationDestinationRequest = {
    channel: NotificationChannel;
    /** Omitted means false. */
    enabled?: boolean;
    memberUuids?: string[];
};
/** Who hears about each kind of event. */
export declare class NotificationDestinationAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List the company members an email alert can be sent to, for tenant and Site alert destinations. */
    members(companySlug?: string, options?: RequestOptions): Promise<AlertMemberList>;
    /**
     * Get where one event is sent for the tenant.
     * @param eventSlug Event slug.
     */
    get(eventSlug: NotificationDestinationEvent, companySlug?: string, options?: RequestOptions): Promise<NotificationDestination>;
    /**
     * Set where one event is sent for the tenant.
     * @param eventSlug Event slug.
     */
    put(eventSlug: NotificationDestinationEvent, body: NotificationDestinationRequest, companySlug?: string, options?: RequestOptions): Promise<NotificationDestination>;
}
