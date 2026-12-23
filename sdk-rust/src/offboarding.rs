//! Running a tenant offboarding request, with the waiver that approves it.

use serde::{Deserialize, Serialize};

use crate::api_path::{api_path, path_value};
use crate::client::CustdClient;
use crate::transport::Method;
use crate::{Result, TenantOffboardingReceipt};

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct OffboardingExecuteRequest {
    pub waiver_reason: String,
    pub waiver_role: String,
    pub waiver_timestamp: String,
}

impl CustdClient {
    /// Execute destructive tenant offboarding.
    pub fn execute_offboarding(
        &self,
        request_uuid: &str,
        request: &OffboardingExecuteRequest,
    ) -> Result<TenantOffboardingReceipt> {
        let path = api_path(
            format!(
                "/api/v1/admin/offboarding/requests/{}/execute",
                path_value(request_uuid)?
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(request))
    }
}
