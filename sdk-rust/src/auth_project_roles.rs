//! An auth project environment's application permissions and roles, and the roles a membership
//! holds (Admin API).
//!
//! Request and response shapes follow the admin-api OpenAPI document.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

/// One permission the environment's application defines.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectPermission {
    pub id: String,
    pub environment_id: String,
    pub slug: String,
    pub name: String,
    pub permission_group: String,
    pub description: String,
    pub created_at: String,
}

/// An environment's application permissions.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectPermissionList {
    pub project_id: String,
    pub environment_id: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub permissions: Vec<AuthProjectPermission>,
}

/// Defines or updates the permission named by the path's slug.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectPermissionUpsertRequest {
    pub name: String,
    pub permission_group: String,
    pub description: String,
}

/// One application role; `organisation_id` is set for a role that belongs to one organisation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectRole {
    pub id: String,
    pub environment_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub organisation_id: Option<String>,
    pub slug: String,
    pub name: String,
    pub is_system: bool,
    /// Permission slugs.
    #[serde(default, deserialize_with = "null_as_empty")]
    pub permissions: Vec<String>,
    pub created_at: String,
}

/// An environment's application roles.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectRoleList {
    pub project_id: String,
    pub environment_id: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub roles: Vec<AuthProjectRole>,
}

/// Creates a role for the environment, or for one organisation when `organisation_id` is set.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectRoleCreateRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub organisation_id: Option<String>,
    pub slug: String,
    pub name: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub permissions: Vec<String>,
}

/// Replaces a role's name and permissions.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectRoleUpdateRequest {
    pub name: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub permissions: Vec<String>,
}

/// Replaces the roles a membership holds: 1 to 20 role slugs.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectMembershipRolesRequest {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub roles: Vec<String>,
}

/// The roles a membership now holds and the union of their permissions.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectMembershipRoles {
    pub project_id: String,
    pub environment_id: String,
    pub membership_id: String,
    pub organisation_id: String,
    pub primary_role: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub roles: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub permissions: Vec<String>,
}

impl CustdClient {
    /// List an environment's application permissions.
    pub fn list_auth_project_permissions(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<AuthProjectPermissionList> {
        let path = environment_path(project_id, environment_id, "permissions");
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Define or update one application permission.
    pub fn upsert_auth_project_permission(
        &self,
        project_id: &str,
        environment_id: &str,
        permission_slug: &str,
        request: &AuthProjectPermissionUpsertRequest,
    ) -> Result<AuthProjectPermission> {
        let path = permission_path(project_id, environment_id, permission_slug);
        self.call(Method::Put, &path, Some(request))
    }

    /// Delete an application permission no role uses.
    pub fn delete_auth_project_permission(
        &self,
        project_id: &str,
        environment_id: &str,
        permission_slug: &str,
    ) -> Result<()> {
        let path = permission_path(project_id, environment_id, permission_slug);
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// List an environment's application roles, with one organisation's own roles when
    /// `organisation_id` is set.
    pub fn list_auth_project_roles(
        &self,
        project_id: &str,
        environment_id: &str,
        organisation_id: Option<&str>,
    ) -> Result<AuthProjectRoleList> {
        let path = api_path(
            environment_path(project_id, environment_id, "roles"),
            &[("organisationId", organisation_id.map(str::to_owned))],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Create an application role for the environment or one organisation.
    pub fn create_auth_project_role(
        &self,
        project_id: &str,
        environment_id: &str,
        request: &AuthProjectRoleCreateRequest,
    ) -> Result<AuthProjectRole> {
        let path = environment_path(project_id, environment_id, "roles");
        self.call(Method::Post, &path, Some(request))
    }

    /// Replace an application role's name and permissions.
    pub fn update_auth_project_role(
        &self,
        project_id: &str,
        environment_id: &str,
        role_id: &str,
        request: &AuthProjectRoleUpdateRequest,
    ) -> Result<AuthProjectRole> {
        let path = role_path(project_id, environment_id, role_id);
        self.call(Method::Put, &path, Some(request))
    }

    /// Delete a custom application role no membership holds.
    pub fn delete_auth_project_role(
        &self,
        project_id: &str,
        environment_id: &str,
        role_id: &str,
    ) -> Result<()> {
        let path = role_path(project_id, environment_id, role_id);
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Replace the roles a membership holds.
    pub fn set_auth_project_membership_roles(
        &self,
        project_id: &str,
        environment_id: &str,
        membership_id: &str,
        request: &AuthProjectMembershipRolesRequest,
    ) -> Result<AuthProjectMembershipRoles> {
        let path = format!(
            "{}/{}/roles",
            environment_path(project_id, environment_id, "memberships"),
            percent_encode(membership_id)
        );
        self.call(Method::Put, &path, Some(request))
    }
}

fn environment_path(project_id: &str, environment_id: &str, resource: &str) -> String {
    format!(
        "/api/v1/admin/auth-projects/{}/environments/{}/{resource}",
        percent_encode(project_id),
        percent_encode(environment_id)
    )
}

fn permission_path(project_id: &str, environment_id: &str, permission_slug: &str) -> String {
    format!(
        "{}/{}",
        environment_path(project_id, environment_id, "permissions"),
        percent_encode(permission_slug)
    )
}

fn role_path(project_id: &str, environment_id: &str, role_id: &str) -> String {
    format!(
        "{}/{}",
        environment_path(project_id, environment_id, "roles"),
        percent_encode(role_id)
    )
}
