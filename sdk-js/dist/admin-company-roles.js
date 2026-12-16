/**
 * Company roles and platform superusers. A company assigns built-in roles, shown as templates to
 * copy, and roles it defines itself. Superuser management needs platform authority.
 */
/** Company roles. Omit `companySlug` to act in your own company; platform callers name it. */
export class CompanyRoleAdminClient {
    constructor(request) {
        this.request = request;
    }
    async list(companySlug) {
        return this.request("GET", companyRolePath("", companySlug));
    }
    async get(roleSlug, companySlug) {
        return this.request("GET", companyRolePath(roleSlug, companySlug));
    }
    async create(body, companySlug) {
        return this.request("POST", companyRolePath("", companySlug), body);
    }
    async update(roleSlug, body, companySlug) {
        return this.request("PUT", companyRolePath(roleSlug, companySlug), body);
    }
    /** Delete a company-defined role and take it from every member who held it. */
    async delete(roleSlug, companySlug) {
        return this.request("DELETE", companyRolePath(roleSlug, companySlug));
    }
}
/** Platform superusers. Every call returns the updated list. */
export class SuperuserAdminClient {
    constructor(request) {
        this.request = request;
    }
    async list() {
        return this.request("GET", "/superusers");
    }
    async grant(userUuid) {
        return this.request("PUT", `/superusers/${encodeURIComponent(userUuid)}`);
    }
    /** The server refuses to remove the last superuser. */
    async remove(userUuid) {
        return this.request("DELETE", `/superusers/${encodeURIComponent(userUuid)}`);
    }
}
function companyRolePath(roleSlug, companySlug) {
    const path = roleSlug ? `/company-roles/${encodeURIComponent(roleSlug)}` : "/company-roles";
    return companySlug ? `${path}?${new URLSearchParams({ companySlug })}` : path;
}
