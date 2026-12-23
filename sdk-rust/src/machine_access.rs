//! Machine access: why the policy refused a call, and the values it uses.
//!
//! A blocked call is refused with [`crate::Error::Api`] whose problem code is
//! [`MACHINE_ACCESS_BLOCKED_CODE`] and whose [`crate::ApiError::machine_access`] names the area and the
//! setting that blocked it. Area, state and decided-by values are open sets; the constants name the
//! ones Custd sends today.

use serde::{Deserialize, Serialize};

/// A machine access setting refused the request.
pub const MACHINE_ACCESS_BLOCKED_CODE: &str = "machine_access_blocked";
/// The machine access policy could not be read; the gate fails closed and the call may be retried.
pub const MACHINE_ACCESS_UNAVAILABLE_CODE: &str = "machine_access_unavailable";

pub const MACHINE_ACCESS_AREA_SITES: &str = "sites";
pub const MACHINE_ACCESS_AREA_REPORTING: &str = "reporting";
pub const MACHINE_ACCESS_AREA_PRIVACY_ERASURE: &str = "privacy_erasure";
pub const MACHINE_ACCESS_AREA_DESTRUCTIVE_JOBS: &str = "destructive_jobs";
pub const MACHINE_ACCESS_AREA_USERS_ACCESS: &str = "users_access";
pub const MACHINE_ACCESS_AREA_PROVISIONING_CREDENTIALS: &str = "provisioning_credentials";
pub const MACHINE_ACCESS_AREA_INGEST_SCHEMAS: &str = "ingest_schemas";
pub const MACHINE_ACCESS_AREA_USAGE_BILLING: &str = "usage_billing";

pub const MACHINE_ACCESS_ALLOWED: &str = "allowed";
pub const MACHINE_ACCESS_BLOCKED: &str = "blocked";
/// A machine override that defers to the company setting.
pub const MACHINE_ACCESS_INHERIT: &str = "inherit";

pub const MACHINE_ACCESS_DECIDED_BY_COMPANY: &str = "company";
pub const MACHINE_ACCESS_DECIDED_BY_MACHINE: &str = "machine";
/// The target company's "Allow Custd support automation" setting, which binds Custd's platform machine.
pub const MACHINE_ACCESS_DECIDED_BY_SUPPORT_AUTOMATION: &str = "support_automation";

/// Why a machine access setting refused a request: the area, which setting blocked it, and the
/// company and client it applied to.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineAccessBlock {
    #[serde(default)]
    pub area: String,
    #[serde(default)]
    pub blocked_by: String,
    #[serde(default)]
    pub company_slug: String,
    #[serde(default)]
    pub client_id: String,
}
