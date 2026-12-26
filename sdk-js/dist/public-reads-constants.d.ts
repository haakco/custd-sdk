/**
 * Calls that carry none of the client's own credentials: a hosted app's public discovery document, a
 * shared site report opened by its link token, the auth-domain inventory an external checker probes
 * with its monitoring key, and a published status page with its email subscriptions.
 */
/** Carries the external checker's monitoring key, its only credential. */
export declare const AUTH_DOMAIN_MONITORING_KEY_HEADER = "X-Custd-Auth-Domain-Monitoring-Key";
