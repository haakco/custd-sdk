/**
 * Company roles and platform superusers. A company assigns built-in roles, shown as templates to
 * copy, and roles it defines itself. Superuser management needs platform authority.
 */

import type { RequestOptions } from "./index.js";

type AdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

/** One role a company can assign. `updatedAt` is absent for built-in roles. */
export type CompanyRole = {
  slug: string;
  name: string;
  description: string;
  builtIn: boolean;
  permissions: string[];
  /** How many members hold the role. */
  memberCount: number;
  updatedAt?: string;
};

/** One catalogue permission a company role may hold. */
export type CompanyRolePermission = {
  name: string;
  group: string;
  description: string;
  dangerous: boolean;
};

/** A company's roles, built-in first, with every permission a company role may hold. */
export type CompanyRoleList = {
  companySlug: string;
  roles: CompanyRole[];
  assignablePermissions: CompanyRolePermission[];
};

/** Groups grant every company-role permission in each named group; permissions add single ones. */
export type CompanyRoleUpdate = {
  name: string;
  description?: string;
  groups?: string[];
  permissions?: string[];
};

export type CompanyRoleCreate = CompanyRoleUpdate & { slug: string };

/** A removed role and how many members it was taken from. */
export type CompanyRoleDeleteResult = { slug: string; unassignedMembers: number };

/** A person who holds the platform superuser role. */
export type Superuser = { userUuid: string; email: string; since: string };

export type SuperuserList = { superusers: Superuser[] };

/** Company roles. Omit `companySlug` to act in your own company; platform callers name it. */
export class CompanyRoleAdminClient {
  constructor(private readonly request: AdminRequester) {}

  async list(companySlug?: string): Promise<CompanyRoleList> {
    return this.request("GET", companyRolePath("", companySlug));
  }

  async get(roleSlug: string, companySlug?: string): Promise<CompanyRole> {
    return this.request("GET", companyRolePath(roleSlug, companySlug));
  }

  async create(body: CompanyRoleCreate, companySlug?: string): Promise<CompanyRole> {
    return this.request("POST", companyRolePath("", companySlug), body);
  }

  async update(roleSlug: string, body: CompanyRoleUpdate, companySlug?: string): Promise<CompanyRole> {
    return this.request("PUT", companyRolePath(roleSlug, companySlug), body);
  }

  /** Delete a company-defined role and take it from every member who held it. */
  async delete(roleSlug: string, companySlug?: string): Promise<CompanyRoleDeleteResult> {
    return this.request("DELETE", companyRolePath(roleSlug, companySlug));
  }
}

/** Platform superusers. Every call returns the updated list. */
export class SuperuserAdminClient {
  constructor(private readonly request: AdminRequester) {}

  async list(): Promise<SuperuserList> {
    return this.request("GET", "/superusers");
  }

  async grant(userUuid: string): Promise<SuperuserList> {
    return this.request("PUT", `/superusers/${encodeURIComponent(userUuid)}`);
  }

  /** The server refuses to remove the last superuser. */
  async remove(userUuid: string): Promise<SuperuserList> {
    return this.request("DELETE", `/superusers/${encodeURIComponent(userUuid)}`);
  }
}

function companyRolePath(roleSlug: string, companySlug?: string): string {
  const path = roleSlug ? `/company-roles/${encodeURIComponent(roleSlug)}` : "/company-roles";
  return companySlug ? `${path}?${new URLSearchParams({ companySlug })}` : path;
}
