//! The roles of a tenant member.

use std::borrow::Cow;

use serde::{Deserialize, Serialize};

/// A member's role: a built-in role (the associated constants) or the slug of a role the
/// company defined.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct TenantRole(pub Cow<'static, str>);

impl TenantRole {
    pub const TENANT_OWNER: Self = Self(Cow::Borrowed("tenant_owner"));
    pub const TENANT_ADMIN: Self = Self(Cow::Borrowed("tenant_admin"));
    pub const TENANT_INGEST_MANAGER: Self = Self(Cow::Borrowed("tenant_ingest_manager"));
    pub const TENANT_ANALYST: Self = Self(Cow::Borrowed("tenant_analyst"));

    /// A company-defined role by its slug.
    pub fn company(slug: impl Into<String>) -> Self {
        Self(Cow::Owned(slug.into()))
    }

    /// The wire value.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}
