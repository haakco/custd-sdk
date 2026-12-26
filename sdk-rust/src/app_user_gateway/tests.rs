//! The app-user gateway against the contract every SDK shares.

use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::Instant;

use super::*;
use crate::testing::{FakeCustd, FakeCustdConfig, FakeTokenOptions};
use crate::transport::{HttpRequest, HttpResponse, HttpStream, Transport, TransportError};
use crate::{ClientCredentials, CustdClient, CustdEnvironment};

const FIXTURE: &str = include_str!("../../../contract-fixtures/app-user-gateway.json");
const OTHER_ENVIRONMENT: &str = "01a104c3-fd1a-7f2e-9c54-5d3b4a1c9f10";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Fixture {
    environment_id: String,
    organisation_id: String,
    subject: String,
    import_id: String,
    server_credential_routes: Vec<String>,
    import_fields: Vec<AppUserImportField>,
    cases: Vec<Case>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Case {
    name: String,
    role: String,
    #[serde(default)]
    permissions: Vec<String>,
    #[serde(default)]
    import_permissions: Vec<String>,
    request: CaseRequest,
    upstream: VecDeque<Upstream>,
    response: CaseResponse,
    #[serde(default)]
    app_rows: Vec<AppUserImportedRow>,
    #[serde(default)]
    app_fails: bool,
    #[serde(default)]
    app_undone: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CaseRequest {
    method: String,
    path: String,
    #[serde(default)]
    query: BTreeMap<String, String>,
    body: Option<Value>,
    body_bytes: Option<usize>,
    token: Option<String>,
}

#[derive(Deserialize)]
struct CaseResponse {
    status: u16,
    #[serde(default)]
    body: Value,
}

#[derive(Deserialize)]
struct Upstream {
    method: String,
    path: String,
    #[serde(default)]
    query: BTreeMap<String, String>,
    body: Option<Value>,
    status: u16,
    response: Option<Value>,
}

/// Answers the fixture's upstream calls in order; the fake answers the rest.
struct Scripted {
    fake: Arc<dyn Transport>,
    server_routes: Vec<String>,
    calls: Mutex<VecDeque<Upstream>>,
}

impl Transport for Scripted {
    fn send(&self, request: &HttpRequest) -> std::result::Result<HttpResponse, TransportError> {
        let url = url::Url::parse(&request.url).expect("request URL");
        if !self
            .server_routes
            .iter()
            .any(|prefix| url.path().starts_with(prefix))
        {
            return self.fake.send(request);
        }
        let want = self
            .calls
            .lock()
            .unwrap()
            .pop_front()
            .unwrap_or_else(|| panic!("unexpected upstream call {}", request.url));
        let query: BTreeMap<String, String> = url.query_pairs().into_owned().collect();
        assert_eq!(request.method.as_str(), want.method);
        assert_eq!(url.path(), want.path);
        assert_eq!(query, want.query);
        if let Some(body) = &want.body {
            let sent = request.body.as_deref().expect("upstream body");
            assert_eq!(&serde_json::from_slice::<Value>(sent).unwrap(), body);
        }
        Ok(HttpResponse {
            status: want.status,
            headers: vec![("content-type".to_owned(), "application/json".to_owned())],
            body: want
                .response
                .map(|response| response.to_string().into_bytes())
                .unwrap_or_default(),
        })
    }

    fn stream(&self, request: &HttpRequest) -> std::result::Result<HttpStream, TransportError> {
        self.fake.stream(request)
    }
}

fn scripted_app(fake: &FakeCustd, transport: Arc<Scripted>) -> AppClient {
    let environment: CustdEnvironment = fake.client().environment().expect("environment").clone();
    let credentials = ClientCredentials {
        token_url: environment.token_url.clone(),
        client_id: environment.app_client_id.clone(),
        client_secret: environment.app_client_secret.clone(),
        audience: Some(environment.api_audience.clone()),
        scopes: Vec::new(),
    };
    CustdClient::with_client_credentials_and_transport(
        environment.api_url.clone(),
        credentials,
        transport,
        Arc::new(Instant::now),
    )
    .expect("client")
    .with_environment(environment)
    .app()
}

fn token(fake: &FakeCustd, fixture: &Fixture, case: &Case) -> String {
    let kind = case.request.token.as_deref();
    let token = fake.mint_token(&FakeTokenOptions {
        subject: fixture.subject.clone(),
        organisation_id: fixture.organisation_id.clone(),
        role: case.role.clone(),
        permissions: case.permissions.clone(),
        environment_id: (kind == Some("otherEnvironment")).then(|| OTHER_ENVIRONMENT.to_owned()),
        ..FakeTokenOptions::default()
    });
    match kind {
        Some("none") => String::new(),
        Some("forged") => format!("{}AAAAAAAA", &token[..token.len() - 8]),
        _ => token,
    }
}

/// Null and absent are the same answer.
fn without_nulls(value: Value) -> Value {
    match value {
        Value::Object(fields) => fields
            .into_iter()
            .filter(|(_, value)| !value.is_null())
            .map(|(name, value)| (name, without_nulls(value)))
            .collect(),
        Value::Array(items) => items.into_iter().map(without_nulls).collect(),
        other => other,
    }
}

fn run(fixture: &Fixture, mut case: Case) {
    let fake = FakeCustd::with_config(FakeCustdConfig {
        environment_id: fixture.environment_id.clone(),
        ..FakeCustdConfig::default()
    });
    let transport = Arc::new(Scripted {
        fake: Arc::clone(&fake.client().transport),
        server_routes: fixture.server_credential_routes.clone(),
        calls: Mutex::new(std::mem::take(&mut case.upstream)),
    });
    let rows = Arc::new(Mutex::new(Vec::new()));
    let undone = Arc::new(Mutex::new(Vec::new()));
    let (stored, removed, fails) = (Arc::clone(&rows), Arc::clone(&undone), case.app_fails);
    let organisation = fixture.organisation_id.clone();
    let imports = AppUserGatewayImports {
        fields: fixture.import_fields.clone(),
        permissions: case.import_permissions.clone(),
        on_committed: Some(Arc::new(move |principal, _import_id, batch| {
            assert_eq!(principal.organisation_id, organisation);
            if fails {
                return Err("database password is hunter2".into());
            }
            stored.lock().unwrap().extend_from_slice(batch);
            Ok(())
        })),
        on_undone: Some(Arc::new(move |_principal, import_id| {
            removed.lock().unwrap().push(import_id.to_owned());
            Ok(())
        })),
        ..AppUserGatewayImports::default()
    };
    let gateway =
        AppUserGateway::new(scripted_app(&fake, Arc::clone(&transport)), imports).expect("gateway");

    let query = url::form_urlencoded::Serializer::new(String::new())
        .extend_pairs(&case.request.query)
        .finish();
    let body = match (&case.request.body, case.request.body_bytes) {
        (Some(body), _) => body.to_string().into_bytes(),
        (None, Some(bytes)) => vec![b'x'; bytes],
        (None, None) => Vec::new(),
    };
    let answer = gateway.handle(&AppUserGatewayRequest {
        method: &case.request.method,
        path: &case.request.path,
        query: &query,
        body: &body,
        bearer_token: &token(&fake, fixture, &case),
    });

    let got = serde_json::from_slice(&answer.body).unwrap_or(Value::Null);
    assert_eq!(answer.status, case.response.status, "{}: {got}", case.name);
    assert_eq!(
        without_nulls(got),
        without_nulls(case.response.body),
        "{}",
        case.name
    );
    assert!(transport.calls.lock().unwrap().is_empty(), "{}", case.name);
    assert_eq!(*rows.lock().unwrap(), case.app_rows, "{}", case.name);
    let expected_undone = if case.app_undone {
        vec![fixture.import_id.clone()]
    } else {
        Vec::new()
    };
    assert_eq!(*undone.lock().unwrap(), expected_undone, "{}", case.name);
}

#[test]
fn answers_the_shared_contract() {
    let mut fixture: Fixture = serde_json::from_str(FIXTURE).expect("fixture");
    let cases = std::mem::take(&mut fixture.cases);
    assert!(!cases.is_empty());
    for case in cases {
        run(&fixture, case);
    }
}

#[test]
fn fake_custd_refuses_app_user_tokens_like_custd() {
    let fixture: Fixture = serde_json::from_str(FIXTURE).expect("fixture");
    let fake = FakeCustd::new();
    let token = fake.mint_token(&FakeTokenOptions::default());
    let environment = fake.client().environment().expect("environment").clone();
    let mut person = CustdClient::new(environment.api_url.clone(), token);
    person.transport = Arc::clone(&fake.client().transport);
    let person = person.with_environment(environment).app();
    let answers = [
        person.entitlements().list_plans().err(),
        person.inbox().get_preferences(&fixture.subject).err(),
        person.imports().undo("org-1", "import-1").err(),
    ];
    for answer in answers {
        assert!(matches!(answer, Some(Error::Api(api)) if api.status == 401));
    }
}
