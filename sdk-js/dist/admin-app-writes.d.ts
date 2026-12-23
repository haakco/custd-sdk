/** Problem codes the app write routes answer with (409). */
export declare const APP_WRITE_PROBLEM_CODES: {
    /** A usage batch that would register a meter past the app's 32; nothing in it is stored. */
    readonly usageMeterLimit: "app_usage_meter_limit";
    /** A server credential past the app's limit. */
    readonly serverCredentialLimit: "app_server_credential_limit";
    /** A replayed audit event id with other content; the batch is rolled back. */
    readonly auditReplayChanged: "app_audit_replay_changed";
};
export type AppWriteProblemCode = (typeof APP_WRITE_PROBLEM_CODES)[keyof typeof APP_WRITE_PROBLEM_CODES];
