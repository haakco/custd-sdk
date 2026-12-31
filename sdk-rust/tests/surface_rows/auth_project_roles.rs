use custd_sdk::{
    AuthProjectMembershipRoles, AuthProjectMembershipRolesRequest, AuthProjectPermission,
    AuthProjectPermissionList, AuthProjectPermissionUpsertRequest, AuthProjectRole,
    AuthProjectRoleCreateRequest, AuthProjectRoleList, AuthProjectRoleUpdateRequest,
};

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/permissions",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/permissions",
            |c| drop(c.custd.list_auth_project_permissions("p-1", "e-1")),
            round_trip::<AuthProjectPermissionList>,
        ),
        row(
            "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/permissions/{permissionSlug}",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/permissions/s-1",
            |c| {
                drop(c.custd.upsert_auth_project_permission(
                    "p-1",
                    "e-1",
                    "s-1",
                    &AuthProjectPermissionUpsertRequest::default(),
                ))
            },
            round_trip::<AuthProjectPermission>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/permissions/{permissionSlug}",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/permissions/s-1",
            |c| drop(c.custd.delete_auth_project_permission("p-1", "e-1", "s-1")),
        ),
        row(
            "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/roles?organisationId=o-1",
            |c| drop(c.custd.list_auth_project_roles("p-1", "e-1", Some("o-1"))),
            round_trip::<AuthProjectRoleList>,
        ),
        row(
            "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/roles",
            |c| {
                drop(c.custd.create_auth_project_role(
                    "p-1",
                    "e-1",
                    &AuthProjectRoleCreateRequest::default(),
                ))
            },
            round_trip::<AuthProjectRole>,
        ),
        row(
            "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles/{roleId}",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/roles/r-1",
            |c| {
                drop(c.custd.update_auth_project_role(
                    "p-1",
                    "e-1",
                    "r-1",
                    &AuthProjectRoleUpdateRequest::default(),
                ))
            },
            round_trip::<AuthProjectRole>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles/{roleId}",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/roles/r-1",
            |c| drop(c.custd.delete_auth_project_role("p-1", "e-1", "r-1")),
        ),
        row(
            "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/memberships/{membershipId}/roles",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/memberships/m-1/roles",
            |c| {
                drop(c.custd.set_auth_project_membership_roles(
                    "p-1",
                    "e-1",
                    "m-1",
                    &AuthProjectMembershipRolesRequest::default(),
                ))
            },
            round_trip::<AuthProjectMembershipRoles>,
        ),
    ]
}
