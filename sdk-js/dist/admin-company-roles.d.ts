import { type ApiRequester, type RequestOptions } from "./request.js";
/** Company role. */
export type CompanyRole = {
    slug: string;
    name: string;
    description: string;
    builtIn: boolean;
    permissions: string[];
    memberCount: number;
    updatedAt?: string;
};
/** Company role create request. */
export type CompanyRoleCreate = {
    /** You choose it: a-z, 0-9, - or _, not starting tenant_ or system_. 2 to 63 characters. */
    slug: string;
    /** 1 to 255 characters. */
    name: string;
    /** At most 1000 characters. */
    description?: string;
    /** Permission groups, from assignablePermissions in the role list. */
    groups?: string[];
    /** Permission names, from assignablePermissions in the role list. */
    permissions?: string[];
};
/** Company role delete response. */
export type CompanyRoleDeleteResult = {
    slug: string;
    unassignedMembers: number;
};
/** Company role list response. */
export type CompanyRoleList = {
    companySlug: string;
    roles: CompanyRole[];
    assignablePermissions: CompanyRolePermission[];
};
/** Company role permission. */
export type CompanyRolePermission = {
    name: string;
    group: string;
    description: string;
    dangerous: boolean;
};
/** Company role update request. */
export type CompanyRoleUpdate = {
    /** 1 to 255 characters. */
    name: string;
    /** At most 1000 characters. */
    description?: string;
    /** Permission groups, from assignablePermissions in the role list. */
    groups?: string[];
    /** Permission names, from assignablePermissions in the role list. */
    permissions?: string[];
};
/** Roles a company defines, and their permissions. */
export declare class CompanyRoleAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create a company role from permission groups and permissions. */
    create(body: CompanyRoleCreate, companySlug?: string, options?: RequestOptions): Promise<CompanyRole>;
    /** List the company's roles and the permissions a role may hold. */
    list(companySlug?: string, options?: RequestOptions): Promise<CompanyRoleList>;
    /**
     * Get one role and exactly what it grants.
     * @param roleSlug Role slug: a built-in role name or a company role slug.
     */
    get(roleSlug: string, companySlug?: string, options?: RequestOptions): Promise<CompanyRole>;
    /**
     * Replace a company role's name, description and permissions.
     * @param roleSlug Company role slug.
     */
    update(roleSlug: string, body: CompanyRoleUpdate, companySlug?: string, options?: RequestOptions): Promise<CompanyRole>;
    /**
     * Remove a company role and take it from everyone who holds it.
     * @param roleSlug Role slug: a built-in role name or a company role slug.
     */
    delete(roleSlug: string, companySlug?: string, options?: RequestOptions): Promise<CompanyRoleDeleteResult>;
}
