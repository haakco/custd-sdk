//! Company roles (Admin API `/api/v1/admin/company-roles`) and platform superusers
//! (`/api/v1/admin/superusers`).
//!
//! A company assigns built-in roles, shown as templates to copy, and roles it defines itself.
//! Pass `None` for `company_slug` to act in your own company; platform callers name it.
//! Superuser management needs platform authority.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

const COMPANY_ROLES: &str = "/api/v1/admin/company-roles";
const SUPERUSERS: &str = "/api/v1/admin/superusers";

/// One role a company can assign. `updated_at` is absent for built-in roles.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanyRole {
    pub slug: String,
    pub name: String,
    pub description: String,
    pub built_in: bool,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub permissions: Vec<String>,
    /// How many members hold the role.
    pub member_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
}

/// One catalogue permission a company role may hold.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanyRolePermission {
    pub name: String,
    pub group: String,
    pub description: String,
    pub dangerous: bool,
}

/// A company's roles, built-in first, with every permission a company role may hold.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanyRoleList {
    pub company_slug: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub roles: Vec<CompanyRole>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub assignable_permissions: Vec<CompanyRolePermission>,
}

/// Creates a company-defined role. Groups grant every company-role permission in each named
/// group; permissions add single ones.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanyRoleCreateRequest {
    pub slug: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub description: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub groups: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub permissions: Vec<String>,
}

/// Replaces a company-defined role's name, description and permissions.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanyRoleUpdateRequest {
    pub name: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub description: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub groups: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub permissions: Vec<String>,
}

/// A removed role and how many members it was taken from.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanyRoleDeleteResult {
    pub slug: String,
    pub unassigned_members: i64,
}

/// A person who holds the platform superuser role.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Superuser {
    pub user_uuid: String,
    pub email: String,
    pub since: String,
}

/// Every current superuser.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SuperuserList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub superusers: Vec<Superuser>,
}

fn company_role_path(role_slug: Option<&str>, company_slug: Option<&str>) -> String {
    let path = match role_slug {
        Some(slug) => format!("{COMPANY_ROLES}/{}", percent_encode(slug)),
        None => COMPANY_ROLES.to_owned(),
    };
    api_path(path, &[], company_slug)
}

fn superuser_path(user_uuid: &str) -> String {
    format!("{SUPERUSERS}/{}", percent_encode(user_uuid))
}

impl CustdClient {
    /// List a company's roles, built-in first, and every permission a company role may hold.
    pub fn list_company_roles(&self, company_slug: Option<&str>) -> Result<CompanyRoleList> {
        self.call(Method::Get, &company_role_path(None, company_slug), NO_BODY)
    }

    /// Get one company role.
    pub fn get_company_role(
        &self,
        role_slug: &str,
        company_slug: Option<&str>,
    ) -> Result<CompanyRole> {
        self.call(
            Method::Get,
            &company_role_path(Some(role_slug), company_slug),
            NO_BODY,
        )
    }

    /// Create a company-defined role.
    pub fn create_company_role(
        &self,
        request: &CompanyRoleCreateRequest,
        company_slug: Option<&str>,
    ) -> Result<CompanyRole> {
        self.call(
            Method::Post,
            &company_role_path(None, company_slug),
            Some(request),
        )
    }

    /// Replace a company-defined role's name, description and permissions.
    pub fn update_company_role(
        &self,
        role_slug: &str,
        request: &CompanyRoleUpdateRequest,
        company_slug: Option<&str>,
    ) -> Result<CompanyRole> {
        self.call(
            Method::Put,
            &company_role_path(Some(role_slug), company_slug),
            Some(request),
        )
    }

    /// Delete a company-defined role and take it from every member who held it.
    pub fn delete_company_role(
        &self,
        role_slug: &str,
        company_slug: Option<&str>,
    ) -> Result<CompanyRoleDeleteResult> {
        self.call(
            Method::Delete,
            &company_role_path(Some(role_slug), company_slug),
            NO_BODY,
        )
    }

    /// List every current superuser.
    pub fn list_superusers(&self) -> Result<SuperuserList> {
        self.call(Method::Get, SUPERUSERS, NO_BODY)
    }

    /// Make a person a superuser; returns the updated list.
    pub fn grant_superuser(&self, user_uuid: &str) -> Result<SuperuserList> {
        self.call(Method::Put, &superuser_path(user_uuid), NO_BODY)
    }

    /// Take the superuser role from a person; returns the updated list. The server refuses to
    /// remove the last superuser.
    pub fn remove_superuser(&self, user_uuid: &str) -> Result<SuperuserList> {
        self.call(Method::Delete, &superuser_path(user_uuid), NO_BODY)
    }
}
