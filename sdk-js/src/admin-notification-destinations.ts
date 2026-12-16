/**
 * Where each tenant notification event is delivered: by email to chosen company members, or to the tenant's
 * webhook or Slack subscriptions.
 */

import type { RequestOptions } from "./index.js";

type NonAdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

/** The notification events a tenant routes itself. */
export type NotificationDestinationEvent =
  | "error_issue_alert"
  | "site_finding_opened"
  | "site_incident"
  | "site_ai_allowance"
  | "storage_alert_triggered";

/** Every notification event slug Custd reports on a destination. */
export type NotificationEventSlug =
  | NotificationDestinationEvent
  | "email_relay_test_send"
  | "identity_verify_email"
  | "identity_reset_password"
  | "user_welcome"
  | "application_invitation"
  | "site_status_page_confirm"
  | "site_status_page_update";

export type NotificationChannel = "email" | "webhook" | "slack";

/** A company member an email alert can be sent to. */
export type AlertMember = {
  userUuid: string;
  name: string;
  email: string;
};

/** Every current company member an email alert can be sent to. */
export type AlertMemberList = { members: AlertMember[] };

export type NotificationDestination = {
  eventSlug: NotificationEventSlug;
  channel: NotificationChannel;
  enabled: boolean;
  /** False until the tenant saves a destination for this event. */
  configured: boolean;
  /** On the email channel, the chosen members who are still members of the company. */
  recipients: AlertMember[];
};

export type NotificationDestinationRequest = {
  channel: NotificationChannel;
  enabled: boolean;
  /** The email channel's members, by user UUID. A non-member is refused with alert_member_unknown. */
  memberUuids?: string[];
};

export class NotificationDestinationAdminClient {
  constructor(private readonly request: NonAdminRequester) {}

  /** Lists the company members an email alert can be sent to, for tenant and Site alert destinations. */
  members(companySlug?: string): Promise<AlertMemberList> {
    return this.request("GET", destinationPath("members", companySlug));
  }

  get(eventSlug: NotificationDestinationEvent, companySlug?: string): Promise<NotificationDestination> {
    return this.request("GET", destinationPath(eventSlug, companySlug));
  }

  put(
    eventSlug: NotificationDestinationEvent,
    body: NotificationDestinationRequest,
    companySlug?: string,
  ): Promise<NotificationDestination> {
    return this.request("PUT", destinationPath(eventSlug, companySlug), body);
  }
}

function destinationPath(eventSlug: string, companySlug?: string): string {
  const path = `/notification-destinations/${encodeURIComponent(eventSlug)}`;
  return companySlug ? `${path}?companySlug=${encodeURIComponent(companySlug)}` : path;
}
