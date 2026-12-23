//! The file of a finished error issue export.

use crate::Result;
use crate::api_path::{api_path, path_value};
use crate::client::CustdClient;
use crate::transport::Method;

/// A downloaded error issue export and its media type.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ErrorIssueExportDownload {
    pub content_type: String,
    pub bytes: Vec<u8>,
}

impl CustdClient {
    /// Download a completed error issue export as raw JSON or CSV bytes.
    pub fn download_error_issue_export(
        &self,
        export_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssueExportDownload> {
        let path = api_path(
            format!(
                "/api/v1/error-issues/exports/{}/download",
                path_value(export_uuid)?
            ),
            &[],
            company_slug,
        );
        let response = self.send_bytes(Method::Get, &path, None)?;
        let content_type = response
            .header("content-type")
            .unwrap_or("application/octet-stream")
            .to_owned();
        Ok(ErrorIssueExportDownload {
            content_type,
            bytes: response.body,
        })
    }
}
