//! App asset processing routes (`/api/v1/app-processing/{slug}/...`), formula-safe CSV export,
//! and deterministic line-level three-way merge helpers.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::api_path::path_value;
use crate::client::CustdClient;
use crate::transport::Method;
use crate::{Error, Result};

/// Request to export rows as formula-safe RFC-4180 CSV.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessingCsvExportRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub filename: Option<String>,
    pub columns: Vec<String>,
    pub rows: Vec<BTreeMap<String, Value>>,
    pub neutralize_formulas: bool,
}

/// Exported CSV text and response content type.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProcessingCsvExportResult {
    pub content_type: String,
    pub csv: String,
}

impl CustdClient {
    /// Export rows as RFC-4180 CSV with optional formula neutralization.
    pub fn export_processing_csv(
        &self,
        environment_id: &str,
        organisation_id: &str,
        request: &ProcessingCsvExportRequest,
    ) -> Result<ProcessingCsvExportResult> {
        let path = format!(
            "/api/v1/processing/environments/{}/organisations/{}/exports/csv",
            path_value(environment_id)?,
            path_value(organisation_id)?,
        );
        let payload = serde_json::to_vec(request)
            .map_err(|err| Error::InvalidInput(format!("encode csv export request: {err}")))?;
        let response = self.send_bytes(Method::Post, &path, Some(("application/json", payload)))?;
        let content_type = response
            .headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case("content-type"))
            .map(|(_, v)| v.clone())
            .unwrap_or_else(|| "text/csv; charset=utf-8".to_owned());
        let csv = String::from_utf8(response.body)
            .map_err(|err| Error::InvalidInput(format!("decode csv export utf-8: {err}")))?;
        Ok(ProcessingCsvExportResult { content_type, csv })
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
