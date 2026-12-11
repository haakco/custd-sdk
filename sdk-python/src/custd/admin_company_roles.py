"""Company roles and platform superusers.

``client.admin.company_roles`` lists, creates, updates and deletes the roles a company assigns:
built-in roles, shown as templates to copy, and roles the company defines. Omit ``company_slug``
to act in your own company; platform callers name it. ``client.admin.superusers`` grants and
removes the platform superuser role and needs platform authority.
"""

from __future__ import annotations

from typing import NotRequired, TypedDict

from ._wire import decode, request
from .client import AdminClient, quote_path

_COMPANY_ROLES = "/api/v1/admin/company-roles"
_SUPERUSERS = "/api/v1/admin/superusers"


class CompanyRole(TypedDict):
    slug: str
    name: str
    description: str
    builtIn: bool
    permissions: list[str]
    memberCount: int
    updatedAt: NotRequired[str]


class CompanyRolePermission(TypedDict):
    name: str
    group: str
    description: str
    dangerous: bool


class CompanyRoleList(TypedDict):
    companySlug: str
    roles: list[CompanyRole]
    assignablePermissions: list[CompanyRolePermission]


class CompanyRoleUpdateRequest(TypedDict):
    """Groups grant every company-role permission in each named group; permissions add single ones."""

    name: str
    description: NotRequired[str]
    groups: NotRequired[list[str]]
    permissions: NotRequired[list[str]]


class CompanyRoleCreateRequest(CompanyRoleUpdateRequest):
    slug: str


class CompanyRoleDeleteResult(TypedDict):
    slug: str
    unassignedMembers: int


class Superuser(TypedDict):
    userUuid: str
    email: str
    since: str


class SuperuserList(TypedDict):
    superusers: list[Superuser]


class CompanyRoleAdminClient:
    """Manages the roles a company assigns to its members."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def list(self, *, company_slug: str | None = None) -> CompanyRoleList:
        """List a company's roles, built-in first, and every permission a company role may hold."""
        return decode(
            CompanyRoleList,
            request(self._admin, "GET", _COMPANY_ROLES, query={"companySlug": company_slug}),
        )

    def get(self, role_slug: str, *, company_slug: str | None = None) -> CompanyRole:
        """Get one company role."""
        return decode(
            CompanyRole,
            request(self._admin, "GET", _role_path(role_slug), query={"companySlug": company_slug}),
        )

    def create(self, body: CompanyRoleCreateRequest, *, company_slug: str | None = None) -> CompanyRole:
        """Create a company-defined role."""
        return decode(
            CompanyRole,
            request(self._admin, "POST", _COMPANY_ROLES, query={"companySlug": company_slug}, body=dict(body)),
        )

    def update(self, role_slug: str, body: CompanyRoleUpdateRequest, *, company_slug: str | None = None) -> CompanyRole:
        """Replace a company-defined role's name, description and permissions."""
        return decode(
            CompanyRole,
            request(self._admin, "PUT", _role_path(role_slug), query={"companySlug": company_slug}, body=dict(body)),
        )

    def delete(self, role_slug: str, *, company_slug: str | None = None) -> CompanyRoleDeleteResult:
        """Delete a company-defined role and take it from every member who held it."""
        return decode(
            CompanyRoleDeleteResult,
            request(self._admin, "DELETE", _role_path(role_slug), query={"companySlug": company_slug}),
        )


class SuperuserAdminClient:
    """Grants and removes the platform superuser role; every call returns the updated list."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def list(self) -> SuperuserList:
        """List every current superuser."""
        return decode(SuperuserList, request(self._admin, "GET", _SUPERUSERS))

    def grant(self, user_uuid: str) -> SuperuserList:
        """Make a person a superuser."""
        return decode(SuperuserList, request(self._admin, "PUT", f"{_SUPERUSERS}/{quote_path(user_uuid)}"))

    def remove(self, user_uuid: str) -> SuperuserList:
        """Take the superuser role from a person; the server refuses to remove the last superuser."""
        return decode(SuperuserList, request(self._admin, "DELETE", f"{_SUPERUSERS}/{quote_path(user_uuid)}"))


def _role_path(role_slug: str) -> str:
    return f"{_COMPANY_ROLES}/{quote_path(role_slug)}"
