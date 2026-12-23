/**
 * Tenant administrator users and their roles. A user has a global identity state and a
 * per-company membership state, reported separately: disabling an identity and ending a
 * membership are different decisions.
 */
/** The roles a tenant membership can carry. */
export declare const ADMIN_USER_ROLES: {
    readonly tenantOwner: "tenant_owner";
    readonly tenantAdmin: "tenant_admin";
    readonly tenantIngestManager: "tenant_ingest_manager";
    readonly tenantAnalyst: "tenant_analyst";
};
export type AdminUserRole = (typeof ADMIN_USER_ROLES)[keyof typeof ADMIN_USER_ROLES];
