"""Application permissions and roles a project environment defines, and the roles a membership holds."""

from __future__ import annotations

from typing import NotRequired, TypedDict


class AuthProjectPermission(TypedDict):
    id: str
    environmentId: str
    slug: str
    name: str
    permissionGroup: str
    description: str
    createdAt: str


class AuthProjectPermissionList(TypedDict):
    projectId: str
    environmentId: str
    permissions: list[AuthProjectPermission]


class AuthProjectPermissionUpsertRequest(TypedDict):
    name: str
    permissionGroup: str
    description: str


class AuthProjectRole(TypedDict):
    """``organisationId`` is set only on a custom role of one organisation."""

    id: str
    environmentId: str
    slug: str
    name: str
    isSystem: bool
    permissions: list[str]
    createdAt: str
    organisationId: NotRequired[str]


class AuthProjectRoleList(TypedDict):
    projectId: str
    environmentId: str
    roles: list[AuthProjectRole]


class AuthProjectRoleCreateRequest(TypedDict):
    """Name ``organisationId`` for a custom role of that organisation only."""

    slug: str
    name: str
    permissions: list[str]
    organisationId: NotRequired[str]


class AuthProjectRoleUpdateRequest(TypedDict):
    name: str
    permissions: list[str]


class AuthProjectMembershipRolesRequest(TypedDict):
    roles: list[str]


class AuthProjectMembershipRoles(TypedDict):
    """The roles a membership now holds and the permissions they add up to."""

    projectId: str
    environmentId: str
    membershipId: str
    organisationId: str
    primaryRole: str
    roles: list[str]
    permissions: list[str]
