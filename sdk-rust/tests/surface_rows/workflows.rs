//! Surface conformance rows for durable workflows and app reviews.

use custd_sdk::{
    CompanyReviewListQuery, CompanyWorkflowRunListQuery, CreateReviewRequest, CreateReviewResponse,
    DecideReviewRequest, DecideReviewResponse, DeclareReviewTypeRequest, EraseReviewsResponse,
    ListReviewDecisionsResponse, ListReviewTypesResponse, ListReviewsResponse,
    ListWorkflowDefinitionsResponse, ListWorkflowEnvironmentsResponse,
    ListWorkflowRunStepsResponse, ListWorkflowRunsResponse, PublishWorkflowRequest,
    PutWorkflowSettingsRequest, ReviewAnswer, ReviewDetail, ReviewEvidence, ReviewListQuery,
    ReviewStatus, ReviewType, RotateWorkflowSecretRequest, StartWorkflowRunRequest,
    StartWorkflowRunResponse, WorkflowDefinition, WorkflowErasureResponse, WorkflowRun,
    WorkflowRunDetail, WorkflowRunListQuery, WorkflowRunStatus, WorkflowSettings,
    WorkflowSigningSecret, WorkflowStep, WorkflowStepKind, WorkflowUsage,
};
use serde_json::json;

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    let mut rows = run_rows();
    rows.extend(environment_rows());
    rows.extend(review_rows());
    rows
}

fn run_rows() -> Vec<Row> {
    vec![
        row(
            "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs",
            "/api/v1/workflows/environments/env-1/runs?cursor=run-9&limit=10&status=needs_attention&reference=site-42&workflowKey=backup",
            |c| {
                let _ = c.custd.list_workflow_runs(
                    "env-1",
                    &WorkflowRunListQuery {
                        cursor: Some("run-9".into()),
                        limit: Some(10),
                        status: Some(WorkflowRunStatus::NeedsAttention),
                        reference: Some("site-42".into()),
                        workflow_key: Some("backup".into()),
                    },
                );
            },
            round_trip::<ListWorkflowRunsResponse>,
        ),
        row(
            "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs",
            "/api/v1/workflows/environments/env-1/runs",
            |c| {
                let _ = c.custd.start_workflow_run(
                    "env-1",
                    &StartWorkflowRunRequest {
                        workflow_key: "backup".to_owned(),
                        input: Some(json!({ "site": 42 })),
                        reference: Some("site-42".to_owned()),
                        unique_key: Some("backup-site-42".to_owned()),
                    },
                    "start-1",
                );
            },
            round_trip::<StartWorkflowRunResponse>,
        ),
        row(
            "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}",
            "/api/v1/workflows/environments/env-1/runs/run-1",
            |c| {
                let _ = c.custd.get_workflow_run("env-1", "run-1");
            },
            round_trip::<WorkflowRunDetail>,
        ),
        row(
            "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/cancel",
            "/api/v1/workflows/environments/env-1/runs/run-1/cancel",
            |c| {
                let _ = c.custd.cancel_workflow_run("env-1", "run-1");
            },
            round_trip::<WorkflowRun>,
        ),
        row(
            "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/retry",
            "/api/v1/workflows/environments/env-1/runs/run-1/retry",
            |c| {
                let _ = c.custd.retry_workflow_run("env-1", "run-1");
            },
            round_trip::<WorkflowRun>,
        ),
        row(
            "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/steps",
            "/api/v1/workflows/environments/env-1/runs/run-1/steps?cursor=4&limit=10",
            |c| {
                let _ = c
                    .custd
                    .list_workflow_run_steps("env-1", "run-1", Some("4"), Some(10));
            },
            round_trip::<ListWorkflowRunStepsResponse>,
        ),
        row(
            "workflow-api GET /api/v1/workflows/runs",
            "/api/v1/workflows/runs?cursor=run-9&limit=10&status=running&reference=site-42&workflowKey=backup&environmentUuid=env-1",
            |c| {
                let _ = c
                    .custd
                    .list_company_workflow_runs(&CompanyWorkflowRunListQuery {
                        cursor: Some("run-9".into()),
                        limit: Some(10),
                        status: Some(WorkflowRunStatus::Running),
                        reference: Some("site-42".into()),
                        workflow_key: Some("backup".into()),
                        environment_uuid: Some("env-1".into()),
                    });
            },
            round_trip::<ListWorkflowRunsResponse>,
        ),
    ]
}

fn environment_rows() -> Vec<Row> {
    vec![
        row(
            "workflow-api GET /api/v1/workflows/environments",
            "/api/v1/workflows/environments",
            |c| {
                let _ = c.custd.list_workflow_environments();
            },
            round_trip::<ListWorkflowEnvironmentsResponse>,
        ),
        row(
            "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions",
            "/api/v1/workflows/environments/env-1/definitions",
            |c| {
                let _ = c.custd.list_workflow_definitions("env-1");
            },
            round_trip::<ListWorkflowDefinitionsResponse>,
        ),
        row(
            "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}",
            "/api/v1/workflows/environments/env-1/definitions/backup",
            |c| {
                let _ = c.custd.get_workflow_definition("env-1", "backup");
            },
            round_trip::<WorkflowDefinition>,
        ),
        row(
            "workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}",
            "/api/v1/workflows/environments/env-1/definitions/backup",
            |c| {
                let _ = c
                    .custd
                    .publish_workflow_definition("env-1", "backup", &backup());
            },
            round_trip::<WorkflowDefinition>,
        ),
        bodiless(
            "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/export",
            "/api/v1/workflows/environments/env-1/export?reference=site-42",
            |c| {
                let _ =
                    c.custd
                        .export_workflow_data("env-1", Some("site-42"), &mut std::io::sink());
            },
        ),
        row(
            "workflow-api DELETE /api/v1/workflows/environments/{environmentUuid}/references/{reference}",
            "/api/v1/workflows/environments/env-1/references/site-42",
            |c| {
                let _ = c.custd.erase_workflow_reference("env-1", "site-42");
            },
            round_trip::<WorkflowErasureResponse>,
        ),
        row(
            "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/settings",
            "/api/v1/workflows/environments/env-1/settings",
            |c| {
                let _ = c.custd.get_workflow_settings("env-1");
            },
            round_trip::<WorkflowSettings>,
        ),
        row(
            "workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/settings",
            "/api/v1/workflows/environments/env-1/settings",
            |c| {
                let _ = c.custd.put_workflow_settings(
                    "env-1",
                    &PutWorkflowSettingsRequest {
                        enabled: true,
                        call_url: "https://hub.example.com/custd".to_owned(),
                        max_concurrent_calls: Some(5),
                        retention_days: Some(7),
                    },
                );
            },
            round_trip::<WorkflowSettings>,
        ),
        row(
            "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/settings/test",
            "/api/v1/workflows/environments/env-1/settings/test",
            |c| {
                let _ = c.custd.test_workflow_settings("env-1");
            },
            round_trip::<WorkflowSettings>,
        ),
        row(
            "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/signing-secret",
            "/api/v1/workflows/environments/env-1/signing-secret",
            |c| {
                let _ = c.custd.get_workflow_signing_secret("env-1");
            },
            round_trip::<WorkflowSigningSecret>,
        ),
        row(
            "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/signing-secret/rotate",
            "/api/v1/workflows/environments/env-1/signing-secret/rotate",
            |c| {
                let _ = c.custd.rotate_workflow_signing_secret(
                    "env-1",
                    Some(&RotateWorkflowSecretRequest {
                        revoke_previous: Some(true),
                    }),
                );
            },
            round_trip::<WorkflowSigningSecret>,
        ),
        row(
            "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/usage",
            "/api/v1/workflows/environments/env-1/usage?days=7",
            |c| {
                let _ = c.custd.get_workflow_usage("env-1", Some(7));
            },
            round_trip::<WorkflowUsage>,
        ),
    ]
}

fn review_rows() -> Vec<Row> {
    vec![
        row(
            "workflow-api GET /api/v1/reviews",
            "/api/v1/reviews?cursor=review-9&limit=10&status=waiting&typeKey=flagged-file&reference=site-42&fingerprint=9f2c&answer=safe&environmentUuid=env-1",
            |c| {
                let _ = c.custd.list_company_reviews(&CompanyReviewListQuery {
                    cursor: Some("review-9".into()),
                    limit: Some(10),
                    status: Some(ReviewStatus::Waiting),
                    type_key: Some("flagged-file".into()),
                    reference: Some("site-42".into()),
                    fingerprint: Some("9f2c".into()),
                    answer: Some("safe".into()),
                    environment_uuid: Some("env-1".into()),
                });
            },
            round_trip::<ListReviewsResponse>,
        ),
        bodiless(
            "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/export",
            "/api/v1/reviews/environments/env-1/export?reference=site-42",
            |c| {
                let _ = c
                    .custd
                    .export_reviews("env-1", Some("site-42"), &mut std::io::sink());
            },
        ),
        row(
            "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items",
            "/api/v1/reviews/environments/env-1/items?cursor=review-9&limit=10&status=decided&typeKey=flagged-file&reference=site-42&fingerprint=9f2c&answer=safe",
            |c| {
                let _ = c.custd.list_reviews(
                    "env-1",
                    &ReviewListQuery {
                        cursor: Some("review-9".into()),
                        limit: Some(10),
                        status: Some(ReviewStatus::Decided),
                        type_key: Some("flagged-file".into()),
                        reference: Some("site-42".into()),
                        fingerprint: Some("9f2c".into()),
                        answer: Some("safe".into()),
                    },
                );
            },
            round_trip::<ListReviewsResponse>,
        ),
        row(
            "workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items",
            "/api/v1/reviews/environments/env-1/items",
            |c| {
                let _ = c.custd.create_review(
                    "env-1",
                    &CreateReviewRequest {
                        type_key: "flagged-file".to_owned(),
                        reference: "site-42".to_owned(),
                        fingerprint: "9f2c".to_owned(),
                        title: "a.php".to_owned(),
                        evidence: vec![ReviewEvidence {
                            name: "Changed lines".to_owned(),
                            text: "+ eval($x);".to_owned(),
                        }],
                    },
                );
            },
            round_trip::<CreateReviewResponse>,
        ),
        row(
            "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}",
            "/api/v1/reviews/environments/env-1/items/review-1",
            |c| {
                let _ = c.custd.get_review("env-1", "review-1");
            },
            round_trip::<ReviewDetail>,
        ),
        row(
            "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions",
            "/api/v1/reviews/environments/env-1/items/review-1/decisions?cursor=decision-9&limit=10",
            |c| {
                let _ = c.custd.list_review_decisions(
                    "env-1",
                    "review-1",
                    Some("decision-9"),
                    Some(10),
                );
            },
            round_trip::<ListReviewDecisionsResponse>,
        ),
        row(
            "workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions",
            "/api/v1/reviews/environments/env-1/items/review-1/decisions",
            |c| {
                let _ = c.custd.decide_review(
                    "env-1",
                    "review-1",
                    &DecideReviewRequest {
                        answer: "safe".to_owned(),
                        reason: "A theme file.".to_owned(),
                    },
                );
            },
            round_trip::<DecideReviewResponse>,
        ),
        row(
            "workflow-api DELETE /api/v1/reviews/environments/{environmentUuid}/references/{reference}",
            "/api/v1/reviews/environments/env-1/references/site-42",
            |c| {
                let _ = c.custd.erase_review_reference("env-1", "site-42");
            },
            round_trip::<EraseReviewsResponse>,
        ),
        row(
            "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types",
            "/api/v1/reviews/environments/env-1/types",
            |c| {
                let _ = c.custd.list_review_types("env-1");
            },
            round_trip::<ListReviewTypesResponse>,
        ),
        row(
            "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}",
            "/api/v1/reviews/environments/env-1/types/flagged-file",
            |c| {
                let _ = c.custd.get_review_type("env-1", "flagged-file");
            },
            round_trip::<ReviewType>,
        ),
        row(
            "workflow-api PUT /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}",
            "/api/v1/reviews/environments/env-1/types/flagged-file",
            |c| {
                let _ = c.custd.declare_review_type(
                    "env-1",
                    "flagged-file",
                    &DeclareReviewTypeRequest {
                        name: "Flagged file".to_owned(),
                        answers: vec![ReviewAnswer {
                            key: "safe".to_owned(),
                            name: "Safe".to_owned(),
                            person_only: None,
                        }],
                        covers_matching: Some(true),
                    },
                );
            },
            round_trip::<ReviewType>,
        ),
    ]
}

fn backup() -> PublishWorkflowRequest {
    PublishWorkflowRequest {
        name: "Backup".to_owned(),
        steps: vec![WorkflowStep {
            key: "copy".to_owned(),
            kind: WorkflowStepKind::Call,
            next: vec!["end".to_owned()],
            days: None,
            hours: None,
            minutes: None,
            seconds: None,
            until_input: None,
        }],
    }
}
