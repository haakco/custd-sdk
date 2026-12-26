//! Replays contract-fixtures/app-processing.json through the app processing server calls and tests three_way_merge.

mod support;

use custd_sdk::{
    AppProcessingCategory, AppProcessingCreateJobRequest, AppProcessingJobListQuery,
    AppProcessingMergeCandidatesRequest, AppProcessingMode, AppProcessingUsageQuery, CustdClient,
    ProcessingMergeStats, ProcessingMergeStrategy, UpdateAppProcessingConfigRequest,
    three_way_merge,
};
use serde_json::{Value, json};
use support::{Answer, FakeServer, answer};

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/app-processing.json");
    serde_json::from_str::<Value>(contents).unwrap()[key].to_string()
}

fn start(answers: Vec<Answer>) -> (FakeServer, CustdClient) {
    let server = FakeServer::start(answers);
    let client = CustdClient::new(&server.base_url, "app-server-token");
    (server, client)
}

fn sent(server: &FakeServer) -> (String, Value) {
    let received = server.next();
    assert_eq!(
        received.header("authorization"),
        Some("Bearer app-server-token")
    );
    let body = serde_json::from_str(&received.body).unwrap_or(Value::Null);
    (format!("{} {}", received.method, received.target), body)
}

#[test]
fn app_processing_routes_follow_wire_contract() {
    let org_id = "01950000-0000-7000-8000-000000000001";
    let (server, client) = start(vec![
        answer(202, &fixture("jobQueued")),
        answer(200, &fixture("jobList")),
        answer(200, &fixture("jobQueued")),
        answer(200, &fixture("status")),
        answer(201, &fixture("jobMerged")),
    ]);

    let created = client
        .create_app_processing_job(
            "meridian",
            &AppProcessingCreateJobRequest {
                file_id: "file-1".to_owned(),
                organisation_id: org_id.to_owned(),
                mode: Some(AppProcessingMode::Auto),
                pipeline_version: Some("v1".to_owned()),
                prompt_version: Some("v1".to_owned()),
                model_key: Some("vision-default".to_owned()),
            },
        )
        .unwrap();
    assert_eq!(created.job_id, "job-1");

    let list = client
        .list_app_processing_jobs(
            "meridian",
            &AppProcessingJobListQuery {
                organisation_id: Some(org_id.to_owned()),
                ..Default::default()
            },
        )
        .unwrap();
    assert_eq!(list.jobs.len(), 1);
    assert_eq!(list.jobs[0].tier_used.as_deref(), Some("native_text"));

    let fetched = client
        .get_app_processing_job("meridian", "job-1", org_id)
        .unwrap();
    assert_eq!(fetched.job_id, "job-1");

    let status = client.get_app_processing_status("meridian").unwrap();
    assert_eq!(status.worker_count, 2);

    let merged = client
        .merge_app_processing_candidates(
            "meridian",
            &AppProcessingMergeCandidatesRequest {
                organisation_id: org_id.to_owned(),
                source_result_uuids: vec!["r1".to_owned(), "r2".to_owned()],
                text_candidate_id: Some("r1".to_owned()),
                description_candidate_id: Some("r2".to_owned()),
                text_override: None,
                description_override: None,
            },
        )
        .unwrap();
    assert_eq!(merged.job_id, "merged-1");
    assert_eq!(merged.engine_used.as_deref(), Some("tesseract"));
    assert_eq!(
        merged.fallback_reason.as_deref(),
        Some("vision_not_opted_in")
    );
    assert_eq!(
        merged.classification_status.as_deref(),
        Some("not_opted_in")
    );

    assert_eq!(
        sent(&server).0,
        "POST /api/v1/processing/environments/meridian/jobs"
    );
    assert_eq!(
        sent(&server),
        (
            format!("GET /api/v1/processing/environments/meridian/jobs?organisationId={org_id}"),
            Value::Null
        )
    );
    assert_eq!(
        sent(&server),
        (
            format!(
                "GET /api/v1/processing/environments/meridian/jobs/job-1?organisationId={org_id}"
            ),
            Value::Null
        )
    );
    assert_eq!(
        sent(&server),
        (
            "GET /api/v1/processing/environments/meridian/status".to_owned(),
            Value::Null
        )
    );
    assert_eq!(
        sent(&server),
        (
            "POST /api/v1/processing/environments/meridian/candidates/merge".to_owned(),
            json!({
                "organisationId": org_id,
                "sourceResultUuids": ["r1", "r2"],
                "textCandidateId": "r1",
                "descriptionCandidateId": "r2",
            })
        )
    );
}

#[test]
fn three_way_merge_strategies() {
    let base = "line1\r\nline2\rline3\nline4\nline5";
    let user = "line1\nline2-user\nline3\nline4-agreed\nline5-user";
    let new = "line1\nline2\nline3-new\nline4-agreed\nline5-new";

    let kept = three_way_merge(base, user, new, ProcessingMergeStrategy::KeepUserEdits);
    assert!(kept.has_conflicts);
    assert_eq!(kept.conflict_count, 1);
    assert_eq!(
        kept.merged_text,
        "line1\nline2-user\nline3-new\nline4-agreed\nline5-user"
    );
    assert_eq!(
        kept.stats,
        ProcessingMergeStats {
            total_lines: 5,
            unchanged_lines: 1,
            user_edited_lines: 2,
            new_result_lines: 1,
            conflict_lines: 1,
        }
    );

    let preferred = three_way_merge(base, user, new, ProcessingMergeStrategy::PreferNewResult);
    assert_eq!(
        preferred.merged_text,
        "line1\nline2-user\nline3-new\nline4-agreed\nline5-new"
    );

    let manual = three_way_merge(base, user, new, ProcessingMergeStrategy::Manual);
    assert!(
        manual
            .merged_text
            .contains("<<<<<<< USER_EDIT\nline5-user\n=======\nline5-new\n>>>>>>> NEW_RESULT")
    );
    assert!(
        manual
            .conflict_details
            .as_deref()
            .unwrap()
            .contains("Line 5: requires manual resolution")
    );
}

#[test]
fn app_processing_config_usage_and_filtered_jobs() {
    let org_id = "01950000-0000-7000-8000-000000000001";
    let (server, client) = start(vec![
        answer(200, &fixture("config")),
        answer(200, &fixture("config")),
        answer(200, &fixture("usage")),
        answer(200, &fixture("jobList")),
    ]);

    let config = client.get_app_processing_config("meridian").unwrap();
    assert!(config.vision_opted_in);
    assert_eq!(config.categories[0].slug, "invoice");

    let updated = client
        .update_app_processing_config(
            "meridian",
            &UpdateAppProcessingConfigRequest {
                vision_opted_in: true,
                preferred_provider: Some("openai".to_owned()),
                preferred_model: Some("gpt-4o-mini".to_owned()),
                monthly_cap_micros_usd: 25_000_000,
                categories: vec![AppProcessingCategory {
                    slug: "invoice".to_owned(),
                    label: "Invoice".to_owned(),
                    description: Some("Billing invoices and statements".to_owned()),
                }],
            },
        )
        .unwrap();
    assert_eq!(updated.platform_max_cap_micros_usd, 500_000_000);

    let usage = client
        .get_app_processing_usage(
            "meridian",
            &AppProcessingUsageQuery {
                month: Some("2026-12".to_owned()),
                organisation_id: Some(org_id.to_owned()),
            },
        )
        .unwrap();
    assert_eq!(usage.vision_jobs_count, 3);
    assert_eq!(usage.fallback_jobs_count, 1);

    let list = client
        .list_app_processing_jobs(
            "meridian",
            &AppProcessingJobListQuery {
                organisation_id: Some(org_id.to_owned()),
                limit: Some(10),
                offset: Some(0),
            },
        )
        .unwrap();
    assert_eq!(list.jobs.len(), 1);

    assert_eq!(
        sent(&server).0,
        "GET /api/v1/processing/environments/meridian/config"
    );
    assert_eq!(
        sent(&server).0,
        "PUT /api/v1/processing/environments/meridian/config"
    );
    assert_eq!(
        sent(&server).0,
        format!(
            "GET /api/v1/processing/environments/meridian/usage?month=2026-12&organisationId={org_id}"
        )
    );
    assert_eq!(
        sent(&server).0,
        format!(
            "GET /api/v1/processing/environments/meridian/jobs?organisationId={org_id}&limit=10&offset=0"
        )
    );
}
