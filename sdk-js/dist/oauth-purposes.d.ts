/**
 * The purposes an OAuth client can be created for: pass one as `purposeProfile` in place of roles and scopes.
 */
/** Manages one existing Site's Site Insights domains. Needs `siteUuid`. */
export declare const OAUTH_PURPOSE_SITE_INSIGHTS = "site_insights";
/**
 * Can only send the telemetry of one existing Site. Needs `siteUuid`. Custd takes the Site from the credential, so the
 * telemetry itself need not name one.
 */
export declare const OAUTH_PURPOSE_TELEMETRY = "telemetry";
/** Lets a hosting platform sync protected domain names. Only platform operators may create one. */
export declare const OAUTH_PURPOSE_PROTECTED_DOMAINS = "protected_domains";
