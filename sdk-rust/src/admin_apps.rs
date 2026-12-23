//! Problem codes of the hosted-app routes.

/// A usage batch that would register a meter past the app's 32; nothing in it is stored (409).
pub const APP_USAGE_METER_LIMIT_CODE: &str = "app_usage_meter_limit";
/// A server credential past the app's limit (409).
pub const APP_SERVER_CREDENTIAL_LIMIT_CODE: &str = "app_server_credential_limit";
/// A replayed audit event id with other content; the batch is rolled back (409).
pub const APP_AUDIT_REPLAY_CHANGED_CODE: &str = "app_audit_replay_changed";
