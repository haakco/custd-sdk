//! Route and response-shape conformance against the Custd operation snapshot.
//!
//! Each row calls one public SDK method through the fake server and names the snapshot operation
//! it implements. The test proves the method and path the SDK sends, decodes the operation's
//! minimal and maximal example responses into the method's response type, and keeps
//! `contract-fixtures/api/coverage/rust.json` equal to the rows.

#[path = "surface_rows/mod.rs"]
mod surface_rows;

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use crate::support::{Answer, FakeServer, Received, answer};
use custd_sdk::{
    CustdClient, MeasurementForecastRun, MeasurementForecastRunRequest, MeasurementObservationBulk,
    MeasurementObservationImport, MeasurementProject, MeasurementProjectCreate,
    MeasurementProjectList, MeasurementTargetCreateRequest, ProjectComplete, ProjectEstimate,
    ProjectEstimateCreate, ProjectEstimateList, SDK_IDENTITY, SiteStatusDraft, SiteStatusPage,
    SiteStatusPublication, SiteStatusSettings, SiteStatusUpdateHistory, SiteStatusUpdateRequest,
};
use serde::de::DeserializeOwned;
use serde_json::{Map, Value};

struct Clients {
    custd: CustdClient,
    /// The fake server's origin, for the routes that take no bearer token.
    base_url: String,
}

type Decode = fn(&Value) -> Result<(), serde_json::Error>;

struct Row {
    id: &'static str,
    path: &'static str,
    call: fn(&Clients),
    decode: Option<Decode>,
    /// The method the SDK sends for an `ANY` operation; otherwise the id's method.
    method: Option<&'static str>,
    /// Answers to the requests the call makes before the operation's own, such as a session's
    /// redeem; those requests are not checked.
    prelude: fn() -> Vec<Answer>,
}

fn shape<T: DeserializeOwned>(value: &Value) -> Result<(), serde_json::Error> {
    T::deserialize(value).map(|_| ())
}

const fn row(id: &'static str, path: &'static str, call: fn(&Clients), decode: Decode) -> Row {
    Row {
        id,
        path,
        call,
        decode: Some(decode),
        method: None,
        prelude: Vec::new,
    }
}

const fn bodiless(id: &'static str, path: &'static str, call: fn(&Clients)) -> Row {
    Row {
        id,
        path,
        call,
        decode: None,
        method: None,
        prelude: Vec::new,
    }
}

/// A row for an `ANY` operation: the SDK must send `method`.
const fn sends(method: &'static str, row: Row) -> Row {
    Row {
        method: Some(method),
        ..row
    }
}

/// A row whose call first makes the requests `prelude` answers.
const fn after(prelude: fn() -> Vec<Answer>, row: Row) -> Row {
    Row { prelude, ..row }
}

fn project_create() -> MeasurementProjectCreate {
    MeasurementProjectCreate {
        company_slug: None,
        project_code: "launch".to_owned(),
        name: "Launch".to_owned(),
        kind: "deadline_forecast".to_owned(),
        description: None,
        series: vec![],
        target: MeasurementTargetCreateRequest {
            target_code: "all".to_owned(),
            name: "All".to_owned(),
            target_value: 10.0,
            target_date: None,
            state: "active".to_owned(),
        },
    }
}

fn estimate() -> ProjectEstimateCreate {
    ProjectEstimateCreate {
        estimated_at: None,
        low_date: "2026-12-01".to_owned(),
        high_date: "2026-12-10".to_owned(),
        note: None,
    }
}

fn complete() -> ProjectComplete {
    ProjectComplete {
        completed_at: "2026-12-05T00:00:00Z".to_owned(),
    }
}

fn no_rows() -> MeasurementObservationBulk {
    MeasurementObservationBulk { rows: vec![] }
}

fn draft() -> SiteStatusDraft {
    SiteStatusDraft {
        title: "Status".to_owned(),
        components: vec![],
    }
}

const PROJECTS: &str = "/api/v1/admin/measurement/projects?companySlug=acme";

fn measurement_rows() -> Vec<Row> {
    vec![
        row(
            "admin-api POST /api/v1/admin/measurement/projects",
            PROJECTS,
            |c| {
                drop(
                    c.custd
                        .create_measurement_project(&project_create(), Some("acme")),
                )
            },
            shape::<MeasurementProject>,
        ),
        row(
            "admin-api GET /api/v1/admin/measurement/projects",
            PROJECTS,
            |c| drop(c.custd.list_measurement_projects(Some("acme"))),
            shape::<MeasurementProjectList>,
        ),
        row(
            "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}",
            "/api/v1/admin/measurement/projects/p-1?companySlug=acme",
            |c| drop(c.custd.get_measurement_project("p-1", Some("acme"))),
            shape::<MeasurementProject>,
        ),
        row(
            "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/observations:bulk",
            "/api/v1/admin/measurement/projects/p-1/observations:bulk?companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .add_measurement_observations("p-1", &no_rows(), Some("acme")),
                )
            },
            shape::<MeasurementObservationImport>,
        ),
        row(
            "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/observations:csv",
            "/api/v1/admin/measurement/projects/p-1/observations:csv?companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .import_measurement_observations_csv("p-1", "a\n", 0, Some("acme")),
                )
            },
            shape::<MeasurementObservationImport>,
        ),
        row(
            "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/estimates",
            "/api/v1/admin/measurement/projects/p-1/estimates?companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .create_project_estimate("p-1", &estimate(), Some("acme")),
                )
            },
            shape::<ProjectEstimate>,
        ),
        row(
            "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}/estimates",
            "/api/v1/admin/measurement/projects/p-1/estimates?companySlug=acme",
            |c| drop(c.custd.list_project_estimates("p-1", Some("acme"))),
            shape::<ProjectEstimateList>,
        ),
        row(
            "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/complete",
            "/api/v1/admin/measurement/projects/p-1/complete?companySlug=acme",
            |c| drop(c.custd.complete_project("p-1", &complete(), Some("acme"))),
            shape::<MeasurementProject>,
        ),
        row(
            "analytics-api POST /api/v1/measurement/projects/{projectUuid}/forecast-runs",
            "/api/v1/measurement/projects/p-1/forecast-runs",
            |c| {
                let request = MeasurementForecastRunRequest::default();
                drop(c.custd.run_measurement_forecast("p-1", &request));
            },
            shape::<MeasurementForecastRun>,
        ),
        row(
            "analytics-api GET /api/v1/measurement/projects/{projectUuid}/forecast-runs/{runUuid}",
            "/api/v1/measurement/projects/p-1/forecast-runs/r-1",
            |c| drop(c.custd.get_measurement_forecast_run("p-1", "r-1")),
            shape::<MeasurementForecastRun>,
        ),
    ]
}

const STATUS_PAGE: &str = "/api/v1/site-domains/d-1/status-page?companySlug=acme";

fn status_page_rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/status-page",
            "/api/v1/site-domains/d-1/status-page?companySlug=acme",
            |c| drop(c.custd.get_status_page_settings("d-1", Some("acme"))),
            shape::<SiteStatusSettings>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/status-page/preview",
            "/api/v1/site-domains/d-1/status-page/preview?companySlug=acme",
            |c| drop(c.custd.preview_status_page("d-1", &draft(), Some("acme"))),
            shape::<SiteStatusPage>,
        ),
        row(
            "admin-api PUT /api/v1/site-domains/{domainUuid}/status-page",
            STATUS_PAGE,
            |c| drop(c.custd.publish_status_page("d-1", &draft(), Some("acme"))),
            shape::<SiteStatusPublication>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/site-domains/{domainUuid}/status-page",
            STATUS_PAGE,
            |c| drop(c.custd.unpublish_status_page("d-1", Some("acme"))),
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/status-page/updates",
            "/api/v1/site-domains/d-1/status-page/updates?companySlug=acme",
            |c| {
                let request = SiteStatusUpdateRequest {
                    request_uuid: "u-1".to_owned(),
                    message: "Fixed".to_owned(),
                };
                drop(
                    c.custd
                        .post_status_page_update("d-1", &request, Some("acme")),
                );
            },
            shape::<SiteStatusUpdateHistory>,
        ),
    ]
}

fn rows() -> Vec<Row> {
    let mut rows = measurement_rows();
    rows.extend(status_page_rows());
    rows.extend(surface_rows::site_rows());
    rows.extend(surface_rows::admin_rows());
    rows.extend(surface_rows::measurement_and_reporting_rows());
    rows.extend(surface_rows::platform_admin_rows());
    rows.extend(surface_rows::ingest_rows());
    rows
}

fn api_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../contract-fixtures/api")
}

fn read_json(path: &Path) -> Value {
    let text = std::fs::read_to_string(path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    serde_json::from_str(&text).unwrap()
}

/// Runs the row's call against a fake server and returns the operation's own request.
fn capture(row: &Row) -> Received {
    let mut answers = (row.prelude)();
    let skipped = answers.len();
    answers.push(answer(204, ""));
    let server = FakeServer::start(answers);
    let clients = Clients {
        custd: CustdClient::new(&server.base_url, "t"),
        base_url: server.base_url.clone(),
    };
    (row.call)(&clients);
    for _ in 0..skipped {
        server.next();
    }
    server.next()
}

#[test]
fn every_row_sends_its_operation_method_and_path() {
    for row in rows() {
        let received = capture(&row);
        let method = row
            .method
            .unwrap_or_else(|| row.id.split(' ').nth(1).unwrap());
        assert_ne!(method, "ANY", "{} needs the method it sends", row.id);
        assert_eq!(
            (received.method.as_str(), received.target.as_str()),
            (method, row.path),
            "{} sent body {}",
            row.id,
            received.body
        );
        assert_eq!(
            received.header("x-custd-sdk"),
            Some(SDK_IDENTITY),
            "{}",
            row.id
        );
    }
}

/// What is wrong with the body a row sent, one entry per field.
fn body_mistakes(fields: &[Value], body: &str) -> Vec<String> {
    let sent = if body.is_empty() {
        Map::new()
    } else {
        match serde_json::from_str(body) {
            Ok(Value::Object(sent)) => sent,
            _ => return vec!["the body is not a JSON object".to_owned()],
        }
    };
    let known: BTreeSet<&str> = fields
        .iter()
        .map(|field| field["name"].as_str().unwrap())
        .collect();
    let missing = fields
        .iter()
        .filter(|field| field["required"].as_bool().unwrap())
        .map(|field| field["name"].as_str().unwrap())
        .filter(|name| !sent.contains_key(*name))
        .map(|name| format!("required body field `{name}` is not sent"));
    let unknown = sent
        .keys()
        .filter(|name| !known.contains(name.as_str()))
        .map(|name| format!("body field `{name}` is not in the API description"));
    missing.chain(unknown).collect()
}

/// Each row's call sends every body field its operation requires and none it does not
/// know.
#[test]
fn every_row_sends_the_body_its_operation_describes() {
    let snapshot = read_json(&api_dir().join("operations.json"));
    let operations = snapshot["operations"].as_array().unwrap();
    let mut failures = Vec::new();
    for row in rows() {
        let operation = operations.iter().find(|o| o["id"] == row.id).unwrap();
        let Some(fields) = operation["body"].as_array().filter(|f| !f.is_empty()) else {
            continue;
        };
        let mistakes = body_mistakes(fields, &capture(&row).body);
        if !mistakes.is_empty() {
            failures.push(format!("{}\n    {}", row.id, mistakes.join("\n    ")));
        }
    }
    assert!(failures.is_empty(), "\n{}", failures.join("\n"));
}

/// Declared query parameters a row cannot send together with the others, with the reason.
const UNSENT_QUERY: &[(&str, &str, &str)] = &[];

fn unsent_by_design(row: &Row, name: &str) -> bool {
    UNSENT_QUERY
        .iter()
        .any(|(id, unsent, _)| *id == row.id && *unsent == name)
}

/// The query parameter names a request target carries.
fn query_names(target: &str) -> BTreeSet<String> {
    let query = target.split_once('?').map_or("", |(_, query)| query);
    query
        .split('&')
        .filter(|pair| !pair.is_empty())
        .map(|pair| pair.split('=').next().unwrap().to_owned())
        .collect()
}

/// Each row's call sends every query parameter its operation declares, so every optional filter
/// is reachable from the method.
#[test]
fn every_row_sends_each_declared_query_parameter() {
    let snapshot = read_json(&api_dir().join("operations.json"));
    let operations = snapshot["operations"].as_array().unwrap();
    let mut failures = Vec::new();
    for row in rows() {
        let operation = operations.iter().find(|o| o["id"] == row.id).unwrap();
        let sent = query_names(row.path);
        for parameter in operation["query"].as_array().into_iter().flatten() {
            let name = parameter["name"].as_str().unwrap();
            let required = parameter["required"].as_bool().unwrap();
            let exempt = unsent_by_design(&row, name);
            if !sent.contains(name) && (required || !exempt) {
                let kind = if required { "required" } else { "optional" };
                failures.push(format!("{} does not send {kind} `{name}`", row.id));
            }
        }
    }
    assert!(failures.is_empty(), "\n{}", failures.join("\n"));
}

/// Whether the described operation reads the company platform staff act for from `companySlug`.
fn describes_acting_company(description: &Value, id: &str) -> bool {
    let (method, path) = id.trim_start_matches("billing ").split_once(' ').unwrap();
    let operation = &description["paths"][path][method.to_lowercase()];
    assert!(
        operation.is_object(),
        "{id} is not in the billing description"
    );
    let parameters = operation["parameters"].as_array().into_iter().flatten();
    parameters.into_iter().any(|p| p["name"] == "companySlug")
}

/// Billing calls name the acting company in `companySlug` exactly where Custd reads it. A capacity
/// offer acts for no other company.
#[test]
fn every_billing_row_names_the_acting_company() {
    let billing: Vec<Row> = rows()
        .into_iter()
        .filter(|row| row.id.starts_with("billing "))
        .collect();
    assert!(!billing.is_empty());
    let description = read_json(&api_dir().join("openapi/billing.json"));
    for row in billing {
        let server = FakeServer::start(vec![answer(204, "")]);
        (row.call)(&Clients {
            custd: CustdClient::new(&server.base_url, "t").with_acting_company("acme"),
            base_url: server.base_url.clone(),
        });
        let received = server.next();
        assert_eq!(
            query_names(&received.target).contains("companySlug"),
            describes_acting_company(&description, row.id),
            "{} sent {}",
            row.id,
            received.target
        );
        assert_eq!(received.header("x-custd-effective-company"), None);
    }
}

#[test]
fn coverage_file_lists_exactly_the_rows() {
    let rows: BTreeSet<&str> = rows().iter().map(|row| row.id).collect();
    let coverage = read_json(&api_dir().join("coverage/rust.json"));
    let covered: BTreeSet<&str> = coverage["operations"]
        .as_array()
        .unwrap()
        .iter()
        .map(|id| id.as_str().unwrap())
        .collect();
    assert_eq!(rows, covered);
}

#[test]
fn every_row_decodes_its_example_responses() {
    let snapshot = read_json(&api_dir().join("operations.json"));
    let operations = snapshot["operations"].as_array().unwrap();
    let mut failures = Vec::new();
    for row in rows() {
        let operation = operations
            .iter()
            .find(|operation| operation["id"] == row.id)
            .unwrap_or_else(|| panic!("{} is not in operations.json", row.id));
        let Some(example) = operation["example"].as_str() else {
            continue;
        };
        let Some(decode) = row.decode else {
            failures.push(format!(
                "{} has an example but its row decodes nothing",
                row.id
            ));
            continue;
        };
        let examples = read_json(&api_dir().join(example));
        for variant in ["minimal", "maximal"] {
            if let Err(error) = decode(&examples[variant]) {
                failures.push(format!("{} {variant}: {error}", row.id));
            }
        }
    }
    assert!(failures.is_empty(), "\n{}", failures.join("\n"));
}
