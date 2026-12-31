use custd_sdk::{MobileErrorReport, capture_mobile_error};

use super::body;
use crate::surface_conformance::{Row, bodiless};

pub fn rows() -> Vec<Row> {
    vec![bodiless(
        "ingest-api POST /api/v1/errors/mobile/intake",
        "/api/v1/errors/mobile/intake",
        |c| {
            drop(capture_mobile_error(
                &c.base_url,
                "site_mk_x",
                &body::<MobileErrorReport>(
                    r#"{"platform":"ios","exceptionType":"E","frames":[],"mode":"handled","environment":"prod"}"#,
                ),
            ))
        },
    )]
}
