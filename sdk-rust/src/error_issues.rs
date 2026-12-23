//! The file of a finished error issue export.

use crate::Result;
use crate::transport::HttpResponse;
use crate::uploads::content_type_of;

/// A downloaded error issue export, JSON or CSV, and its media type.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ErrorIssueExportDownload {
    pub content_type: String,
    pub bytes: Vec<u8>,
}

impl ErrorIssueExportDownload {
    pub(crate) fn read(response: HttpResponse) -> Result<Self> {
        Ok(Self {
            content_type: content_type_of(&response),
            bytes: response.body,
        })
    }
}
