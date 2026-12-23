/**
 * Tenant administrator users and their roles. A user has a global identity state and a
 * per-company membership state, reported separately: disabling an identity and ending a
 * membership are different decisions.
 */

/** The roles a tenant membership can carry. */
export const ADMIN_USER_ROLES = {
  tenantOwner: "tenant_owner",
  tenantAdmin: "tenant_admin",
  tenantIngestManager: "tenant_ingest_manager",
  tenantAnalyst: "tenant_analyst",
} as const;

export type AdminUserRole = (typeof ADMIN_USER_ROLES)[keyof typeof ADMIN_USER_ROLES];
