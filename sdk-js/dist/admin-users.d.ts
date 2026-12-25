import { type ApiRequester, type CompanyRequestOptions, type RequestOptions } from "./request.js";
/** Admin user. */
export type AdminUser = {
    userUuid: string;
    email: string;
    companySlug: string;
    /** At least 1 item. */
    roles: string[];
    globalUserState: AdminUserGlobalState;
    membershipState: AdminUserMembershipState;
    createdAt: string;
    lastLoginAt: string | null;
    welcomeNotificationStatus: string;
    deletedAt: string | null;
    deletedByUserUuid: string | null;
    deleteReason: string | null;
};
/** Admin user create request. */
export type AdminUserCreateRequest = {
    companySlug: string;
    email: string;
    /**
     * Role slugs. An app can give roles whose permissions it holds: company roles and the analyst. At least 1
     * item.
     */
    roles: string[];
};
/** Admin user disable request. */
export type AdminUserDisableRequest = {
    reason?: string;
};
/** Admin user enable request. */
export type AdminUserEnableRequest = {
    /** At least 1 item. */
    roles: string[];
};
/** Admin user global user state. */
export declare const ADMIN_USER_GLOBAL_STATES: {
    readonly enabled: "enabled";
    readonly suspended: "suspended";
};
/** Admin user global user state. */
export type AdminUserGlobalState = (typeof ADMIN_USER_GLOBAL_STATES)[keyof typeof ADMIN_USER_GLOBAL_STATES];
/** Admin user list response. */
export type AdminUserListResponse = {
    users: AdminUser[];
};
/** Admin user membership create request. */
export type AdminUserMembershipCreateRequest = {
    companySlug: string;
    /** At least 1 item. */
    roles: string[];
};
/** Admin user membership state. */
export declare const ADMIN_USER_MEMBERSHIP_STATES: {
    readonly active: "active";
    readonly ended: "ended";
};
/** Admin user membership state. */
export type AdminUserMembershipState = (typeof ADMIN_USER_MEMBERSHIP_STATES)[keyof typeof ADMIN_USER_MEMBERSHIP_STATES];
/** Admin user removal request. */
export type AdminUserRemovalRequest = {
    reason: string;
};
/** Admin user role. */
export type AdminUserRoleDescription = {
    /**
     * A built-in role (tenant_owner, tenant_admin, tenant_ingest_manager, tenant_analyst) or the slug of a role
     * the company defined.
     */
    slug: string;
    name: string;
    description: string;
};
/** Admin user role list response. */
export type AdminUserRoleListResponse = {
    roles: AdminUserRoleDescription[];
};
/** Admin user update request. */
export type AdminUserUpdateRequest = {
    /**
     * Role slugs afterwards; one left out is removed. An app adds only roles whose permissions it holds. At
     * least 1 item.
     */
    roles: string[];
};
/** Password reset response. */
export type AdminUserPasswordReset = {
    messageUuid: string;
    deliveryUuids: string[];
};
/** Sign in reset start. */
export type SignInResetStart = {
    /** Secret: never log it. */
    confirmUrl: string;
    expiresAt: string;
};
/** What `list` asks for. */
export type AdminUserListQuery = {
    /** Tenant override for system administrators. */
    companySlug?: string;
    /** Filter by tenant role. */
    role?: string;
    /** Filter by global identity state. */
    globalState?: AdminUserGlobalState;
    /** Filter by tenant membership state. */
    membershipState?: AdminUserMembershipState;
    /** Filter by onboarding notification state. */
    welcomeStatus?: string;
    /** Include ended memberships. */
    includeEnded?: boolean;
    /** Include removed users. System administrators only. */
    includeDeleted?: boolean;
};
/** What `get` asks for. */
export type AdminUserScope = {
    /** Tenant override for system administrators. */
    companySlug?: string;
    /** Include ended memberships. */
    includeEnded?: boolean;
};
/** The options of `disable`. */
export type AdminUserAccountOptions = CompanyRequestOptions & {
    /** Apply the change to the global user identity; system administrators only. */
    globalUser?: boolean;
};
/** User accounts, their memberships and lifecycle. */
export declare class AdminUserAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create an admin user. */
    create(body: AdminUserCreateRequest, options?: RequestOptions): Promise<AdminUser>;
    /** List admin users. */
    list(query?: AdminUserListQuery, options?: RequestOptions): Promise<AdminUserListResponse>;
    /**
     * Get an admin user.
     * @param userUuid Admin user UUID.
     */
    get(userUuid: string, query?: AdminUserScope, options?: RequestOptions): Promise<AdminUser>;
    /**
     * Update an admin user.
     * @param userUuid Admin user UUID.
     */
    update(userUuid: string, body: AdminUserUpdateRequest, companySlug?: string, options?: RequestOptions): Promise<AdminUser>;
    /**
     * Disable an admin user.
     * @param userUuid Admin user UUID.
     */
    disable(userUuid: string, body?: AdminUserDisableRequest, options?: AdminUserAccountOptions): Promise<void>;
    /**
     * Enable an admin user.
     * @param userUuid Admin user UUID.
     */
    enable(userUuid: string, body?: AdminUserEnableRequest, options?: AdminUserAccountOptions): Promise<void>;
    /**
     * Erase a platform user's personal data.
     * @param userUuid Platform user UUID.
     */
    erase(userUuid: string, options?: RequestOptions): Promise<void>;
    /**
     * Add an existing user to a tenant.
     * @param userUuid Existing user UUID.
     */
    addMembership(userUuid: string, body: AdminUserMembershipCreateRequest, options?: RequestOptions): Promise<AdminUser>;
    /**
     * Reset an admin user password.
     * @param userUuid Admin user UUID.
     */
    resetPassword(userUuid: string, query?: AdminUserScope, options?: RequestOptions): Promise<AdminUserPasswordReset>;
    /**
     * Start the reset of a person's sign-in methods.
     * @param userUuid Admin user UUID.
     */
    resetSignIn(userUuid: string, query?: AdminUserScope, options?: RequestOptions): Promise<SignInResetStart>;
    /**
     * Restore a soft-deleted admin user.
     * @param userUuid Admin user UUID.
     */
    restore(userUuid: string, companySlug: string, body: AdminUserRemovalRequest, options?: RequestOptions): Promise<AdminUser>;
    /**
     * Retry an admin user welcome notification.
     * @param userUuid Admin user UUID.
     */
    retryWelcome(userUuid: string, query?: AdminUserScope, options?: RequestOptions): Promise<void>;
    /**
     * Soft-delete an admin user.
     * @param userUuid Admin user UUID.
     */
    softDelete(userUuid: string, companySlug: string, body: AdminUserRemovalRequest, options?: RequestOptions): Promise<AdminUser>;
    /** List admin user roles. */
    listRoles(options?: RequestOptions): Promise<AdminUserRoleListResponse>;
}
