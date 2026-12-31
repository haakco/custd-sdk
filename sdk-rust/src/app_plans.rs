//! Shared wire DTOs for app item dependency plans, updates and Monte Carlo completion forecasts.
//!
//! Mirrors the plan types in `sdk-js/src/app-items.ts`. The plan payload is named [`AppItemPlan`]
//! because [`crate::AppPlan`] is the environment entitlements/billing plan generated from the
//! Admin API.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::wire::null_as_empty;

pub const APP_ITEM_KIND_PLAN: &str = "plan";

/// Forecast completion interval for an app plan part.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct AppForecastInterval {
    pub confidence: f64,
    pub lower: String,
    pub upper: String,
}

/// One part in an app item plan's finish-to-start dependency graph.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlanPart {
    pub item_uuid: String,
    pub required: bool,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub prerequisites: Vec<String>,
    /// True when the referenced item has expired or been deleted.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub missing: Option<bool>,
    /// Minimum days the part takes once its prerequisites finish (for waiting parts).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration_min_days: Option<f64>,
    /// Maximum days the part takes once its prerequisites finish (for waiting parts).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration_max_days: Option<f64>,
    /// RFC 3339 UTC timestamp when a duration-only part (with no prerequisites) started waiting.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration_started_at: Option<String>,
}

/// The plan payload of a plan app item (mirrors `AppPlan` in `sdk-js/src/app-items.ts`).
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItemPlan {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    pub revision: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deadline: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub parts: Vec<AppPlanPart>,
}

/// One observed completion count on a plan forecast timeline.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct AppPlanProgressPoint {
    pub at: String,
    pub completed: u32,
}

/// One projected completion band on a plan forecast timeline.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct AppPlanProgressBand {
    pub at: String,
    pub lower: f64,
    pub median: f64,
    pub upper: f64,
}

/// Per-part completion and critical-path statistics within a plan forecast.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlanPartForecast {
    pub item_uuid: String,
    pub required: bool,
    pub critical_path_fraction: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completion_median: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completion_interval: Option<AppForecastInterval>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub horizon_miss_fraction: Option<f64>,
}

/// Completion forecast of an app item plan.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlanForecast {
    pub revision: i64,
    pub as_of: String,
    pub horizon: String,
    pub model: String,
    pub required_parts: u32,
    pub completed_parts: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub canceled_parts: Option<u32>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub missing_parts: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deadline_probability: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub median: Option<String>,
    /// Median of the immediately preceding stored forecast, when available.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous_median: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lower: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub upper: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub horizon_miss_fraction: Option<f64>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub observed_progress: Vec<AppPlanProgressPoint>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub projected_progress: Vec<AppPlanProgressBand>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub parts: Vec<AppPlanPartForecast>,
}

/// One part inside an [`AppPlanUpdate`] request.
///
/// The optional `link_token` is redacted from [`fmt::Debug`]; never log it.
#[derive(Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlanPartUpdate {
    pub item_uuid: String,
    pub required: bool,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub prerequisites: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub missing: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub link_token: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration_min_days: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration_max_days: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration_started_at: Option<String>,
}

impl fmt::Debug for AppPlanPartUpdate {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppPlanPartUpdate")
            .field("item_uuid", &self.item_uuid)
            .field("required", &self.required)
            .field("prerequisites", &self.prerequisites)
            .field("missing", &self.missing)
            .field(
                "link_token",
                &self.link_token.as_ref().map(|_| "<redacted>"),
            )
            .field("duration_min_days", &self.duration_min_days)
            .field("duration_max_days", &self.duration_max_days)
            .field("duration_started_at", &self.duration_started_at)
            .finish()
    }
}

/// Request to update an app item plan's deadline and parts with optimistic concurrency.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlanUpdate {
    pub expected_revision: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deadline: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub parts: Vec<AppPlanPartUpdate>,
}
