// An app's own running server sends Custd its audit events and usage with an
// app server credential. The app keeps its records; Custd keeps only names,
// ids, outcomes and quantities, which the tenant reads through the audit
// events read and the usage report.
/** App audit outcomes. An app records what finished. */
export const APP_AUDIT_OUTCOMES = {
    success: "success",
    failure: "failure",
    denied: "denied",
};
/** Problem codes the app write routes answer with (409). */
export const APP_WRITE_PROBLEM_CODES = {
    /** A usage batch that would register a meter past the app's 32; nothing in it is stored. */
    usageMeterLimit: "app_usage_meter_limit",
    /** A server credential past the app's limit. */
    serverCredentialLimit: "app_server_credential_limit",
    /** A replayed audit event id with other content; the batch is rolled back. */
    auditReplayChanged: "app_audit_replay_changed",
};
/** App principal authority reasons. `authorized` is the only one that admits. */
export const APP_PRINCIPAL_AUTHORITY_REASONS = {
    authorized: "authorized",
    notMember: "not_member",
    suspended: "suspended",
    appAccessRevoked: "app_access_revoked",
    unknownPrincipal: "unknown_principal",
};
