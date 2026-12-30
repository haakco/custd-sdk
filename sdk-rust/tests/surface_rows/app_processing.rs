//! Surface conformance rows for app asset processing (`/api/v1/processing/environments/{environmentId}/...`).

use custd_sdk::{
    AppProcessingConfig, AppProcessingCreateJobRequest, AppProcessingJob, AppProcessingJobList,
    AppProcessingJobListQuery, AppProcessingMergeCandidatesRequest, AppProcessingStatus,
    AppProcessingUsage, AppProcessingUsageQuery, UpdateAppProcessingConfigRequest,
};

use super::round_trip;
use crate::surface_conformance::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "processing-api POST /api/v1/processing/environments/{environmentId}/jobs",
            "/api/v1/processing/environments/env-1/jobs",
            |c| {
                let _ = c.custd.create_app_processing_job(
                    "env-1",
                    &AppProcessingCreateJobRequest {
                        file_id: "f-1".to_owned(),
                        organisation_id: "o-1".to_owned(),
                        mode: None,
                        pipeline_version: None,
                        prompt_version: None,
                        model_key: None,
                    },
                );
            },
            round_trip::<AppProcessingJob>,
        ),
        row(
            "processing-api GET /api/v1/processing/environments/{environmentId}/jobs",
            "/api/v1/processing/environments/env-1/jobs?organisationId=o-1&limit=10&offset=5",
            |c| {
                let _ = c.custd.list_app_processing_jobs(
                    "env-1",
                    &AppProcessingJobListQuery {
                        organisation_id: Some("o-1".to_owned()),
                        limit: Some(10),
                        offset: Some(5),
                    },
                );
            },
            round_trip::<AppProcessingJobList>,
        ),
        row(
            "processing-api GET /api/v1/processing/environments/{environmentId}/jobs/{jobId}",
            "/api/v1/processing/environments/env-1/jobs/j-1?organisationId=o-1",
            |c| {
                let _ = c.custd.get_app_processing_job("env-1", "j-1", "o-1");
            },
            round_trip::<AppProcessingJob>,
        ),
        row(
            "processing-api GET /api/v1/processing/environments/{environmentId}/status",
            "/api/v1/processing/environments/env-1/status",
            |c| {
                let _ = c.custd.get_app_processing_status("env-1");
            },
            round_trip::<AppProcessingStatus>,
        ),
        row(
            "processing-api POST /api/v1/processing/environments/{environmentId}/candidates/merge",
            "/api/v1/processing/environments/env-1/candidates/merge",
            |c| {
                let _ = c.custd.merge_app_processing_candidates(
                    "env-1",
                    &AppProcessingMergeCandidatesRequest {
                        organisation_id: "o-1".to_owned(),
                        source_result_uuids: vec!["r-1".to_owned()],
                        text_candidate_id: None,
                        description_candidate_id: None,
                        text_override: None,
                        description_override: None,
                    },
                );
            },
            round_trip::<AppProcessingJob>,
        ),
        row(
            "processing-api GET /api/v1/processing/environments/{environmentId}/config",
            "/api/v1/processing/environments/env-1/config",
            |c| {
                let _ = c.custd.get_app_processing_config("env-1");
            },
            round_trip::<AppProcessingConfig>,
        ),
        row(
            "processing-api PUT /api/v1/processing/environments/{environmentId}/config",
            "/api/v1/processing/environments/env-1/config",
            |c| {
                let _ = c.custd.update_app_processing_config(
                    "env-1",
                    &UpdateAppProcessingConfigRequest {
                        vision_opted_in: true,
                        preferred_provider: None,
                        preferred_model: None,
                        monthly_cap_micros_usd: 1000,
                        categories: vec![],
                    },
                );
            },
            round_trip::<AppProcessingConfig>,
        ),
        row(
            "processing-api GET /api/v1/processing/environments/{environmentId}/usage",
            "/api/v1/processing/environments/env-1/usage?month=2026-12&organisationId=o-1",
            |c| {
                let _ = c.custd.get_app_processing_usage(
                    "env-1",
                    &AppProcessingUsageQuery {
                        month: Some("2026-12".to_owned()),
                        organisation_id: Some("o-1".to_owned()),
                    },
                );
            },
            round_trip::<AppProcessingUsage>,
        ),
    ]
}
