//! What an OAuth client is created for: pass one as `purpose_profile` in place of roles and scopes.

/// Manages one existing Site's Site Insights domains. Needs `site_uuid`.
pub const OAUTH_PURPOSE_SITE_INSIGHTS: &str = "site_insights";
/// Can only send the telemetry of one existing Site. Needs `site_uuid`. Custd takes the Site from the
/// credential, so the telemetry itself need not name one.
pub const OAUTH_PURPOSE_TELEMETRY: &str = "telemetry";
/// Lets a hosting platform sync protected domain names. Only platform operators may create one.
pub const OAUTH_PURPOSE_PROTECTED_DOMAINS: &str = "protected_domains";
