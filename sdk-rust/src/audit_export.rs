//! The audit-event export, which streams into the caller's writer instead of memory.

use std::io::Write;

use crate::api_path::api_path;
use crate::client::CustdClient;
use crate::uploads::{REQUEST_ID_HEADER, copy_download, stream_content_type};
use crate::{AuditEventQuery, AuditEventsFormat, Result};

/// What an audit export answered with; the events themselves went to the caller's writer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuditEventExport {
    pub content_type: String,
    /// The server's `X-Request-Id`, when it sent one.
    pub request_id: Option<String>,
}

impl CustdClient {
    /// Export the audit events the filters select, as CSV or JSON, streaming them into `sink`.
    /// The page fields `limit` and `cursor` do not apply to an export and are not sent.
    pub fn export_audit_events(
        &self,
        query: &AuditEventQuery,
        format: AuditEventsFormat,
        company_slug: Option<&str>,
        sink: &mut impl Write,
    ) -> Result<AuditEventExport> {
        let path = api_path(
            "/api/v1/admin/audit/events/export".to_owned(),
            &[
                ("scope", query.scope.map(|v| v.as_str().to_owned())),
                ("affectedTenantSlug", query.affected_tenant_slug.clone()),
                ("since", query.since.clone()),
                ("until", query.until.clone()),
                ("actorKind", query.actor_kind.clone()),
                ("actorReference", query.actor_reference.clone()),
                ("action", query.action.clone()),
                ("resourceType", query.resource_type.clone()),
                ("resourceId", query.resource_id.clone()),
                ("outcome", query.outcome.clone()),
                ("correlationId", query.correlation_id.clone()),
                ("environmentId", query.environment_id.clone()),
                ("changesOnly", query.changes_only.map(|v| v.to_string())),
                ("format", Some(format.as_str().to_owned())),
            ],
            company_slug,
        );
        let mut stream = self.stream_get(&path)?;
        copy_download(&mut stream, sink)?;
        Ok(AuditEventExport {
            content_type: stream_content_type(&stream),
            request_id: stream.header(REQUEST_ID_HEADER).map(str::to_owned),
        })
    }
}
