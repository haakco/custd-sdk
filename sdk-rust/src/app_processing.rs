//! App asset processing routes (`/api/v1/app-processing/{slug}/...`) and deterministic
//! line-level three-way merge helpers.

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Extraction tier policy for an app processing job.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AppProcessingMode {
    #[serde(rename = "deterministic")]
    Deterministic,
    #[serde(rename = "auto")]
    Auto,
    #[serde(rename = "vision")]
    Vision,
}

impl AppProcessingMode {
    /// Returns the wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Deterministic => "deterministic",
            Self::Auto => "auto",
            Self::Vision => "vision",
        }
    }
}

/// Strategy controlling conflict resolution during [`three_way_merge`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ProcessingMergeStrategy {
    #[serde(rename = "KEEP_USER_EDITS")]
    KeepUserEdits,
    #[serde(rename = "PREFER_NEW_RESULT")]
    PreferNewResult,
    #[serde(rename = "MANUAL")]
    Manual,
}

/// Request submitting an organisation file for asynchronous asset processing.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppProcessingCreateJobRequest {
    pub file_id: String,
    pub organisation_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mode: Option<AppProcessingMode>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pipeline_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prompt_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model_key: Option<String>,
}

/// One asynchronous asset-processing job and its extracted outputs.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppProcessingJob {
    pub job_id: String,
    pub app_slug: String,
    pub status: String,
    pub company_id: String,
    pub project_id: String,
    pub environment_id: String,
    pub organisation_id: String,
    pub file_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha256_hex: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detected_content_type: Option<String>,
    pub mode: String,
    pub pipeline_version: String,
    pub prompt_version: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tier_used: Option<String>,
    pub attempt_count: i64,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub cost_micros_usd: i64,
    pub billing_status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub confidence: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extracted_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extracted_metadata: Option<Value>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub result_artifact_file_ids: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_message: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub engine_used: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model_used: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fallback_reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub config_summary: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub classification_status: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub classification_category: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub classification_confidence: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub classification_reason: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
}

/// Processing jobs returned for one organisation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppProcessingJobList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub jobs: Vec<AppProcessingJob>,
}

/// Optional filters and pagination for listing asset-processing jobs.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AppProcessingJobListQuery {
    pub organisation_id: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

/// One configured document classification category for an app.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppProcessingCategory {
    pub slug: String,
    pub label: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
}

/// Asset-processing vision, provider, spend-cap, and classification configuration for an app.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppProcessingConfig {
    pub app_slug: String,
    pub vision_opted_in: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preferred_provider: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preferred_model: Option<String>,
    pub monthly_cap_micros_usd: i64,
    pub platform_max_cap_micros_usd: i64,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub categories: Vec<AppProcessingCategory>,
    pub current_month_spend_micros_usd: i64,
}

/// Request updating an app's asset-processing configuration.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAppProcessingConfigRequest {
    pub vision_opted_in: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preferred_provider: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preferred_model: Option<String>,
    pub monthly_cap_micros_usd: i64,
    pub categories: Vec<AppProcessingCategory>,
}

/// Optional filters for reading monthly app-processing usage.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AppProcessingUsageQuery {
    pub month: Option<String>,
    pub organisation_id: Option<String>,
}

/// Monthly spend and job-count usage summary for an app's asset-processing pipeline.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppProcessingUsage {
    pub month_key: String,
    pub spend_micros_usd: i64,
    pub cap_micros_usd: i64,
    pub platform_max_cap_micros_usd: i64,
    pub fallback_jobs_count: i64,
    pub vision_jobs_count: i64,
}

/// Processing readiness and worker count for an app.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppProcessingStatus {
    pub status: String,
    pub app_slug: String,
    pub worker_count: i64,
}

/// Request combining extraction candidates with optional overrides.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppProcessingMergeCandidatesRequest {
    pub organisation_id: String,
    pub source_result_uuids: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_candidate_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description_candidate_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_override: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description_override: Option<String>,
}

/// Line-level summary counts produced by [`three_way_merge`].
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessingMergeStats {
    pub total_lines: usize,
    pub unchanged_lines: usize,
    pub user_edited_lines: usize,
    pub new_result_lines: usize,
    pub conflict_lines: usize,
}

/// Output of [`three_way_merge`].
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessingMergeResult {
    pub merged_text: String,
    pub has_conflicts: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub conflict_details: Option<String>,
    pub conflict_count: usize,
    pub stats: ProcessingMergeStats,
}

fn split_normalized_lines(text: &str) -> Vec<String> {
    let normalized = text.replace("\r\n", "\n").replace('\r', "\n");
    if normalized.is_empty() {
        return Vec::new();
    }
    normalized.split('\n').map(str::to_owned).collect()
}

fn line_at(lines: &[String], index: usize) -> &str {
    lines.get(index).map(String::as_str).unwrap_or("")
}

fn resolve_merged_line(
    line_num: usize,
    base_line: &str,
    user_line: &str,
    new_line: &str,
    strategy: ProcessingMergeStrategy,
    stats: &mut ProcessingMergeStats,
) -> (String, Option<String>, bool) {
    if base_line == user_line && user_line == new_line {
        stats.unchanged_lines += 1;
        return (base_line.to_owned(), None, false);
    }
    if base_line == user_line {
        stats.new_result_lines += 1;
        return (new_line.to_owned(), None, false);
    }
    if base_line == new_line || user_line == new_line {
        stats.user_edited_lines += 1;
        return (user_line.to_owned(), None, false);
    }
    stats.conflict_lines += 1;
    match strategy {
        ProcessingMergeStrategy::PreferNewResult => (
            new_line.to_owned(),
            Some(format!("Line {line_num}: preferred new result")),
            true,
        ),
        ProcessingMergeStrategy::Manual => (
            format!("<<<<<<< USER_EDIT\n{user_line}\n=======\n{new_line}\n>>>>>>> NEW_RESULT"),
            Some(format!("Line {line_num}: requires manual resolution")),
            true,
        ),
        ProcessingMergeStrategy::KeepUserEdits => (
            user_line.to_owned(),
            Some(format!("Line {line_num}: kept user edit")),
            true,
        ),
    }
}

/// Performs a deterministic line-by-line three-way merge across baseline, user-edited, and new text.
pub fn three_way_merge(
    base: &str,
    user_edited: &str,
    new_result: &str,
    strategy: ProcessingMergeStrategy,
) -> ProcessingMergeResult {
    let base_lines = split_normalized_lines(base);
    let user_lines = split_normalized_lines(user_edited);
    let new_lines = split_normalized_lines(new_result);
    let max_lines = base_lines.len().max(user_lines.len()).max(new_lines.len());

    let mut stats = ProcessingMergeStats {
        total_lines: max_lines,
        ..ProcessingMergeStats::default()
    };
    let mut merged_lines = Vec::with_capacity(max_lines);
    let mut conflicts = Vec::new();
    let mut has_conflicts = false;

    for i in 0..max_lines {
        let (line, detail, conflicted) = resolve_merged_line(
            i + 1,
            line_at(&base_lines, i),
            line_at(&user_lines, i),
            line_at(&new_lines, i),
            strategy,
            &mut stats,
        );
        merged_lines.push(line);
        if conflicted {
            has_conflicts = true;
            if let Some(text) = detail {
                conflicts.push(text);
            }
        }
    }

    ProcessingMergeResult {
        merged_text: merged_lines.join("\n"),
        has_conflicts,
        conflict_details: (!conflicts.is_empty()).then(|| conflicts.join("\n")),
        conflict_count: stats.conflict_lines,
        stats,
    }
}

impl CustdClient {
    /// Submits a file in an organisation for asynchronous asset processing.
    pub fn create_app_processing_job(
        &self,
        slug: &str,
        request: &AppProcessingCreateJobRequest,
    ) -> Result<AppProcessingJob> {
        let path = api_path(
            format!("/api/v1/app-processing/{}/jobs", percent_encode(slug)),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Lists processing jobs for one organisation.
    pub fn list_app_processing_jobs(
        &self,
        slug: &str,
        organisation_id: &str,
    ) -> Result<AppProcessingJobList> {
        self.list_app_processing_jobs_with_query(
            slug,
            &AppProcessingJobListQuery {
                organisation_id: Some(organisation_id.to_owned()),
                ..AppProcessingJobListQuery::default()
            },
        )
    }

    /// Lists processing jobs with optional organisation, limit, and offset filters.
    pub fn list_app_processing_jobs_with_query(
        &self,
        slug: &str,
        query: &AppProcessingJobListQuery,
    ) -> Result<AppProcessingJobList> {
        let path = api_path(
            format!("/api/v1/app-processing/{}/jobs", percent_encode(slug)),
            &[
                ("organisationId", query.organisation_id.clone()),
                ("limit", query.limit.map(|n| n.to_string())),
                ("offset", query.offset.map(|n| n.to_string())),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Reads asset-processing configuration for a hosted app.
    pub fn get_app_processing_config(&self, slug: &str) -> Result<AppProcessingConfig> {
        let path = format!("/api/v1/app-processing/{}/config", percent_encode(slug));
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Updates asset-processing configuration for a hosted app.
    pub fn update_app_processing_config(
        &self,
        slug: &str,
        request: &UpdateAppProcessingConfigRequest,
    ) -> Result<AppProcessingConfig> {
        let path = format!("/api/v1/app-processing/{}/config", percent_encode(slug));
        self.call(Method::Put, &path, Some(request))
    }

    /// Reads monthly asset-processing spend and job counts for a hosted app.
    pub fn get_app_processing_usage(
        &self,
        slug: &str,
        query: &AppProcessingUsageQuery,
    ) -> Result<AppProcessingUsage> {
        let path = api_path(
            format!("/api/v1/app-processing/{}/usage", percent_encode(slug)),
            &[
                ("month", query.month.clone()),
                ("organisationId", query.organisation_id.clone()),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Fetches one processing job by UUID for an organisation.
    pub fn get_app_processing_job(
        &self,
        slug: &str,
        job_id: &str,
        organisation_id: &str,
    ) -> Result<AppProcessingJob> {
        let path = api_path(
            format!(
                "/api/v1/app-processing/{}/jobs/{}",
                percent_encode(slug),
                percent_encode(job_id)
            ),
            &[("organisationId", Some(organisation_id.to_owned()))],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Reads visible asset-processing readiness and worker count for an app.
    pub fn get_app_processing_status(&self, slug: &str) -> Result<AppProcessingStatus> {
        let path = api_path(
            format!("/api/v1/app-processing/{}/status", percent_encode(slug)),
            &[],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Records a merged candidate provenance result for split selection.
    pub fn merge_app_processing_candidates(
        &self,
        slug: &str,
        request: &AppProcessingMergeCandidatesRequest,
    ) -> Result<AppProcessingJob> {
        let path = api_path(
            format!(
                "/api/v1/app-processing/{}/candidates/merge",
                percent_encode(slug)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(request))
    }
}
