//! Decodes and round-trips AppHostingDatabaseExport with and without sourceLabel, capturedAt, and restorable.

use custd_sdk::{AppHostingDatabaseExport, AppHostingDatabaseExportList};
use serde_json::Value;

#[test]
fn database_export_round_trips_new_optional_fields() {
    let contents =
        include_str!("../../contract-fixtures/api/examples/listAppHostingDatabaseExports.json");
    let fixture = serde_json::from_str::<Value>(contents).unwrap();
    let list: AppHostingDatabaseExportList =
        serde_json::from_value(fixture["maximal"].clone()).unwrap();
    let export = &list.exports[0];
    assert_eq!(export.source_label.as_deref(), Some("example"));
    assert_eq!(export.captured_at.as_deref(), Some("2026-11-20T06:00:00Z"));
    assert_eq!(export.restorable, Some(true));

    let encoded = serde_json::to_value(export).unwrap();
    let decoded: AppHostingDatabaseExport = serde_json::from_value(encoded).unwrap();
    assert_eq!(decoded.source_label.as_deref(), Some("example"));
    assert_eq!(decoded.captured_at.as_deref(), Some("2026-11-20T06:00:00Z"));
    assert_eq!(decoded.restorable, Some(true));
}

#[test]
fn database_export_without_new_fields_still_decodes_and_omits_them() {
    let raw = r#"{"id":"exp-2","status":"ready","format":"pg_dump_custom","restoreTool":"pg_restore","downloadable":true}"#;
    let export: AppHostingDatabaseExport = serde_json::from_str(raw).unwrap();
    assert_eq!(export.source_label, None);
    assert_eq!(export.captured_at, None);
    assert_eq!(export.restorable, None);

    let encoded = serde_json::to_value(&export).unwrap();
    let obj = encoded.as_object().unwrap();
    assert!(!obj.contains_key("sourceLabel"));
    assert!(!obj.contains_key("capturedAt"));
    assert!(!obj.contains_key("restorable"));
}
