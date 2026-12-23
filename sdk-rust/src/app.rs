//! Shared wire DTOs for hosted-app items, plans, link collections and conditional reads.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::app_models::AppUncertaintyModel;
use crate::wire::null_as_empty;
use crate::{
    MeasurementProject, MeasurementSeriesCreateRequest, MeasurementTargetCreateRequest,
    ProjectEstimateList,
};

pub const APP_ITEM_KIND_MEASUREMENT_PROJECT: &str = "measurement_project";
pub const APP_ITEM_KIND_LINK_COLLECTION: &str = "link_collection";
pub const APP_ITEM_KIND_UNCERTAINTY_MODEL: &str = "uncertainty_model";
pub const APP_ITEM_KIND_PLAN: &str = "plan";

/// A read that may be answered from the caller's copy.
#[derive(Debug, Clone)]
pub enum Conditional<T> {
    Modified { etag: Option<String>, value: T },
    NotModified,
}

/// Options for a read: `item` reads one entry of a presented link collection; `if_none_match`
/// is the ETag of the last read.
#[derive(Debug, Clone, Default)]
pub struct AppReadOptions {
    pub item: Option<String>,
    pub if_none_match: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItemCreate {
    /// [`APP_ITEM_KIND_MEASUREMENT_PROJECT`], [`APP_ITEM_KIND_LINK_COLLECTION`] or
    /// [`APP_ITEM_KIND_PLAN`].
    pub kind: String,
    /// How long the item may go unchanged before it is deleted; default 7 days.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub idle_expiry_seconds: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub measurement_project: Option<AppMeasurementProjectCreate>,
}

/// The project a measurement item wraps. Custd chooses its project code.
#[derive(Debug, Clone, Serialize)]
pub struct AppMeasurementProjectCreate {
    pub kind: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub series: Vec<MeasurementSeriesCreateRequest>,
    pub target: MeasurementTargetCreateRequest,
}

/// A new item and its two link tokens, each shown only this once.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItemCreated {
    pub item: AppItemRead,
    pub owner_token: String,
    pub share_token: String,
}

/// An item with its kind's content. Links are listed for an owner link only.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItemRead {
    pub item: AppItem,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub links: Vec<AppItemLink>,
    pub measurement_project: Option<MeasurementProject>,
    pub estimates: Option<ProjectEstimateList>,
    pub link_collection: Option<AppLinkCollection>,
    pub plan: Option<AppPlan>,
    pub uncertainty_model: Option<AppUncertaintyModel>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlan {
    pub name: Option<String>,
    pub revision: i64,
    pub deadline: Option<String>,
    pub parts: Vec<AppPlanPart>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlanPart {
    pub item_uuid: String,
    pub required: bool,
    pub prerequisites: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlanForecast {
    pub revision: i64,
    pub as_of: String,
    pub horizon: String,
    pub model: String,
    pub required_parts: u32,
    pub completed_parts: u32,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub missing_parts: Vec<String>,
    pub deadline_probability: Option<f64>,
    pub median: Option<String>,
    pub previous_median: Option<String>,
    pub lower: Option<String>,
    pub upper: Option<String>,
    pub horizon_miss_fraction: Option<f64>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub observed_progress: Vec<AppPlanProgressPoint>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub projected_progress: Vec<AppPlanProgressBand>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AppPlanProgressPoint {
    pub at: String,
    pub completed: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AppPlanProgressBand {
    pub at: String,
    pub lower: u32,
    pub median: u32,
    pub upper: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlanUpdate {
    pub expected_revision: i64,
    pub deadline: Option<String>,
    pub parts: Vec<AppPlanPartUpdate>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPlanPartUpdate {
    #[serde(flatten)]
    pub part: AppPlanPart,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub link_token: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItem {
    pub item_uuid: String,
    pub kind: String,
    /// `owner` or `share`: what the presented link, or the signed-in owner, may do.
    pub role: String,
    /// `unowned`, `yours` or `other`: whether the signed-in caller owns it.
    pub ownership: String,
    pub version: i64,
    pub idle_expiry_seconds: i64,
    pub updated_at: String,
    pub expires_at: String,
}

/// One item of "my items", with its kind's name and short status.
#[derive(Debug, Clone, Deserialize)]
pub struct AppItemSummary {
    #[serde(flatten)]
    pub item: AppItem,
    /// The project's or model's name; empty for a link collection.
    pub name: String,
    /// The project's status; empty for a link collection or a model.
    pub status: String,
}

/// "My items": at most 200, most recently changed first.
#[derive(Debug, Clone, Deserialize)]
pub struct AppItemList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<AppItemSummary>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItemLink {
    pub link_uuid: String,
    pub role: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AppLinkCollection {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub entries: Vec<AppLinkCollectionEntry>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLinkCollectionEntry {
    pub entry_uuid: String,
    pub item_uuid: String,
    pub kind: String,
    pub position: i64,
    pub created_at: String,
}

/// A link with its new token, shown only this once.
#[derive(Clone, Deserialize)]
pub struct AppItemLinkRotated {
    pub link: AppItemLink,
    pub token: String,
}

impl fmt::Debug for AppItemCreated {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppItemCreated")
            .field("item", &self.item)
            .field("owner_token", &"<redacted>")
            .field("share_token", &"<redacted>")
            .finish()
    }
}

impl fmt::Debug for AppItemLinkRotated {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppItemLinkRotated")
            .field("link", &self.link)
            .field("token", &"<redacted>")
            .finish()
    }
}
