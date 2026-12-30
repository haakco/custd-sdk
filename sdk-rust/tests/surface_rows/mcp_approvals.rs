use custd_sdk::{ApproveMCPApprovalRequest, MCPApproval, MCPApprovalList, MCPApprovalProofStart};

use super::round_trip;
use crate::surface_conformance::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/approvals",
            "/api/v1/approvals",
            |c| drop(c.custd.list_mcp_approvals()),
            round_trip::<MCPApprovalList>,
        ),
        row(
            "admin-api GET /api/v1/approvals/{approvalUuid}",
            "/api/v1/approvals/a-1",
            |c| drop(c.custd.get_mcp_approval("a-1")),
            round_trip::<MCPApproval>,
        ),
        row(
            "admin-api POST /api/v1/approvals/{approvalUuid}/approve",
            "/api/v1/approvals/a-1/approve",
            |c| {
                drop(c.custd.approve_mcp_approval(
                    "a-1",
                    &ApproveMCPApprovalRequest {
                        proof: "p-1".to_owned(),
                    },
                ))
            },
            round_trip::<MCPApproval>,
        ),
        row(
            "admin-api POST /api/v1/approvals/{approvalUuid}/proof",
            "/api/v1/approvals/a-1/proof",
            |c| drop(c.custd.start_mcp_approval_proof("a-1")),
            round_trip::<MCPApprovalProofStart>,
        ),
        row(
            "admin-api POST /api/v1/approvals/{approvalUuid}/refuse",
            "/api/v1/approvals/a-1/refuse",
            |c| drop(c.custd.refuse_mcp_approval("a-1")),
            round_trip::<MCPApproval>,
        ),
    ]
}
