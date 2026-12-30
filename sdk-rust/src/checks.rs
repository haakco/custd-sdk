//! Checks some generated calls make on their arguments before sending, or on the answer.

#[cfg(feature = "measurement")]
use crate::MeasurementObservationImport;
#[cfg(feature = "app-hosting")]
use crate::{
    AppHostingBucketObjectRestoreRequest, AppHostingBucketVersionQuery,
    AppHostingDatabaseRestoreRequest,
};
use crate::{Error, Result};

/// Checks the per-row contract: one result per submitted row, and every accepted row names its
/// observation. An HTTP 202 alone does not prove the rows were stored.
#[cfg(feature = "measurement")]
pub(crate) fn validate_import(
    import: MeasurementObservationImport,
    submitted_rows: usize,
) -> Result<MeasurementObservationImport> {
    if import.results.len() != submitted_rows {
        return Err(Error::InvalidResponse(format!(
            "measurement result count {} does not match submitted row count {submitted_rows}",
            import.results.len()
        )));
    }
    let missing = import
        .results
        .iter()
        .position(|r| r.success && r.observation_uuid.as_deref().unwrap_or("").is_empty());
    if let Some(index) = missing {
        return Err(Error::InvalidResponse(format!(
            "measurement result {index} missing observationUuid"
        )));
    }
    Ok(import)
}

#[cfg(feature = "app-hosting")]
fn given(value: &str, needs: &str) -> Result<()> {
    if value.trim().is_empty() {
        return Err(Error::InvalidInput(format!("app hosting {needs}")));
    }
    Ok(())
}

#[cfg(feature = "app-hosting")]
pub(crate) fn check_confirmation(confirm: &str) -> Result<()> {
    given(
        confirm,
        "removal needs the project environment UUID as its confirmation",
    )
}

#[cfg(feature = "app-hosting")]
pub(crate) fn check_organisation(organisation_uuid: &str) -> Result<()> {
    given(organisation_uuid, "org database needs an organisation uuid")
}

#[cfg(feature = "app-hosting")]
pub(crate) fn check_restore_request(request: &AppHostingDatabaseRestoreRequest) -> Result<()> {
    given(&request.export_id, "database restore needs an export id")
}

#[cfg(feature = "app-hosting")]
pub(crate) fn check_bucket_restore_request(
    request: &AppHostingBucketObjectRestoreRequest,
) -> Result<()> {
    given(&request.key, "bucket object restore needs a key")?;
    given(
        &request.version_id,
        "bucket object restore needs a version id",
    )
}

#[cfg(feature = "app-hosting")]
pub(crate) fn check_bucket_version_query(query: &AppHostingBucketVersionQuery) -> Result<()> {
    if query.limit.is_some_and(|limit| limit < 0) {
        return Err(Error::InvalidInput(
            "app hosting bucket version limit must not be negative".to_owned(),
        ));
    }
    Ok(())
}
