//! The tracer, the layer and the job wrapper against a server on this machine.

mod support;

use std::convert::Infallible;
use std::future::Future;
use std::io::Write;
use std::pin::Pin;
use std::task::{Context, Poll};
use std::time::{Duration, Instant};

use custd_sdk::tracing_capture::{
    IncomingRequest, TraceConfig, TraceIds, TraceLayer, Tracer, record_query, report_error,
    time_query,
};
use serde_json::Value;
use support::{FakeServer, answer};
use tower_layer::Layer;
use tower_service::Service;
use ureq::http::{Extensions, Request, Response};

const ENOUGH: Duration = Duration::from_secs(10);

/// Stands for axum's `MatchedPath`.
#[derive(Clone)]
struct Matched(&'static str);

/// The address says what the application does.
#[derive(Clone)]
struct App;

impl Service<Request<()>> for App {
    type Response = Response<()>;
    type Error = Infallible;
    type Future = Pin<Box<dyn Future<Output = Result<Response<()>, Infallible>> + Send>>;

    fn poll_ready(&mut self, _: &mut Context<'_>) -> Poll<Result<(), Infallible>> {
        Poll::Ready(Ok(()))
    }

    fn call(&mut self, request: Request<()>) -> Self::Future {
        // A service may already work here, before its future runs.
        record_query("sqlite", "select 'in call'", Duration::from_millis(1));
        Box::pin(async move {
            let path = request.uri().path();
            let sql = format!("select * from orders where path = '{path}'");
            time_query("postgresql", &sql, tokio::task::yield_now()).await;
            if path.ends_with("/panics") {
                panic!("secret");
            }
            if path.ends_with("/hangs") {
                std::future::pending::<()>().await;
            }
            let status = if path.ends_with("/fails") { 500 } else { 200 };
            Ok(Response::builder().status(status).body(()).unwrap())
        })
    }
}

fn key() -> String {
    format!("site_tk_{}", "a".repeat(48))
}

fn config(server: &FakeServer) -> TraceConfig {
    TraceConfig::new(key(), "api").with_base_url(&server.base_url)
}

fn accepting(count: usize) -> FakeServer {
    FakeServer::start((0..count).map(|_| answer(200, "{}")).collect())
}

fn run<T>(work: impl Future<Output = T>) -> T {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(work)
}

fn matched(extensions: &Extensions) -> Option<String> {
    extensions
        .get::<Matched>()
        .map(|matched| matched.0.to_owned())
}

fn get(path: &str) -> Request<()> {
    let is_health = path.starts_with("/health");
    Request::get(path)
        .extension(Matched(if is_health {
            "/health/{check}"
        } else {
            "/orders/{order}"
        }))
        .body(())
        .unwrap()
}

fn next_spans(server: &FakeServer) -> Vec<Value> {
    let body: Value = serde_json::from_str(&server.next().body).unwrap();
    body["resourceSpans"][0]["scopeSpans"][0]["spans"]
        .as_array()
        .unwrap()
        .clone()
}

fn attribute(span: &Value, key: &str) -> Option<String> {
    let attributes = span["attributes"].as_array().unwrap();
    let found = attributes.iter().find(|one| one["key"] == key)?;
    let value = found["value"].as_object().unwrap().values().next().unwrap();
    Some(value.as_str().map_or(value.to_string(), str::to_owned))
}

#[test]
fn a_request_is_posted_once_and_a_redirect_is_not_followed() {
    let mut redirect = answer(307, "");
    redirect.headers.push(("Location", "/elsewhere"));
    let server = FakeServer::start(vec![redirect, answer(200, "{}")]);
    let tracer = Tracer::new(&config(&server).with_sample(1.0));
    let mut service = TraceLayer::new(tracer.clone(), matched).layer(App);
    let mut request = get("/orders/4711?secret=1");
    let parent = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
    request
        .headers_mut()
        .insert("traceparent", parent.parse().unwrap());
    run(service.call(request)).unwrap();
    // The failed send pauses the next one.
    run(service.call(get("/orders/4712"))).unwrap();
    assert!(tracer.flush(ENOUGH));

    let received = server.next();
    assert_eq!(
        (received.method.as_str(), received.target.as_str()),
        ("POST", "/v1/traces")
    );
    assert_eq!(
        received.header("authorization"),
        Some(format!("Bearer {}", key()).as_str())
    );
    assert_eq!(received.header("content-type"), Some("application/json"));
    for secret in ["4711", "secret", "in call"] {
        assert!(!received.body.contains(secret), "{}", received.body);
    }
    let body: Value = serde_json::from_str(&received.body).unwrap();
    let spans = body["resourceSpans"][0]["scopeSpans"][0]["spans"]
        .as_array()
        .unwrap();
    assert_eq!(spans[0]["name"], "GET /orders/{order}");
    assert_eq!(spans[0]["traceId"], "4bf92f3577b34da6a3ce929d0e0e4736");
    assert_eq!(spans[0]["parentSpanId"], "00f067aa0ba902b7");
    assert_eq!(spans.len(), 3);
    assert_eq!(
        attribute(&spans[2], "db.query.text").unwrap(),
        "select * from orders where path = ?"
    );
    let address = server.base_url.trim_start_matches("http://");
    let mut last = std::net::TcpStream::connect(address).unwrap();
    last.write_all(b"GET /last HTTP/1.1\r\n\r\n").unwrap();
    assert_eq!(server.next().target, "/last");
}

#[test]
fn a_failed_request_is_kept_and_a_health_check_is_not() {
    let server = accepting(1);
    let tracer = Tracer::new(&config(&server).with_sample(0.0));
    let mut service = TraceLayer::new(tracer.clone(), matched).layer(App);
    run(service.call(get("/health/fails"))).unwrap();
    run(service.call(get("/orders/1"))).unwrap();
    run(service.call(get("/orders/1/fails"))).unwrap();
    assert!(tracer.flush(ENOUGH));

    let spans = next_spans(&server);
    assert_eq!(spans[0]["name"], "GET /orders/{order}");
    assert_eq!(attribute(&spans[0], "custd.trace.kept").unwrap(), "error");
    assert_eq!(
        attribute(&spans[0], "http.response.status_code").unwrap(),
        "500"
    );
}

#[test]
fn a_panic_is_a_failed_request_and_still_reaches_the_application() {
    let server = accepting(1);
    let tracer = Tracer::new(&config(&server).with_sample(0.0));
    let mut service = TraceLayer::new(tracer.clone(), matched).layer(App);
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        run(service.call(get("/orders/1/panics")))
    }));
    assert!(result.is_err());
    assert!(tracer.flush(ENOUGH));

    let spans = next_spans(&server);
    assert_eq!(attribute(&spans[0], "error.type").unwrap(), "panic");
    assert_eq!(spans[0]["status"]["code"], 2);
}

#[test]
fn a_slow_request_that_its_caller_gave_up_on_is_kept() {
    let server = accepting(1);
    let tracer = Tracer::new(&config(&server).with_sample(0.0).with_slow_ms(20));
    let mut service = TraceLayer::new(tracer.clone(), matched).layer(App);
    run(async {
        let request = service.call(get("/orders/1/hangs"));
        let ended = tokio::time::timeout(Duration::from_millis(40), request).await;
        assert!(ended.is_err());
    });
    assert!(tracer.flush(ENOUGH));

    let spans = next_spans(&server);
    assert_eq!(attribute(&spans[0], "custd.trace.kept").unwrap(), "slow");
    assert_eq!(attribute(&spans[0], "http.response.status_code"), None);
    assert!(spans[0].get("status").is_none());
}

async fn handle(tracer: Tracer, name: &'static str) -> TraceIds {
    let request = IncomingRequest {
        method: "GET",
        path: "/",
        route: Some(format!("/{name}")),
        traceparent: None,
    };
    let work = async {
        for _ in 0..3 {
            let sql = format!("select {name}");
            time_query("sqlite", &sql, tokio::task::yield_now()).await;
        }
        report_error(name).unwrap()
    };
    tracer.trace_request(request, work, |_| 200).await
}

#[test]
fn requests_that_take_turns_on_one_thread_never_mix() {
    let server = accepting(2);
    let tracer = Tracer::new(&config(&server).with_sample(0.0));
    let (first, second) = run(async {
        let first = tokio::spawn(handle(tracer.clone(), "first"));
        let second = tokio::spawn(handle(tracer.clone(), "second"));
        (first.await.unwrap(), second.await.unwrap())
    });
    assert_ne!(first.trace_id, second.trace_id);
    for _ in 0..2 {
        let spans = next_spans(&server);
        let (name, ids) = if spans[0]["name"] == "GET /first" {
            ("select first", &first)
        } else {
            ("select second", &second)
        };
        assert_eq!(spans[0]["traceId"], ids.trace_id.as_str());
        assert_eq!(spans[0]["spanId"], ids.span_id.as_str());
        assert_eq!(attribute(&spans[0], "custd.trace.kept").unwrap(), "error");
        assert_eq!(spans.len(), 4);
        for span in &spans[1..] {
            assert_eq!(attribute(span, "db.query.text").unwrap(), name);
        }
    }
}

#[test]
fn a_job_inside_a_job_is_a_part_of_it() {
    let server = accepting(1);
    let tracer = Tracer::new(&config(&server).with_sample(0.0));
    let result: Result<(), std::fmt::Error> = run(tracer.trace_job("Outer", async {
        let inner: Result<(), std::fmt::Error> = tracer
            .trace_job("Inner", async {
                record_query("sqlite", "select 1", Duration::from_millis(1));
                Err(std::fmt::Error)
            })
            .await;
        inner
    }));
    assert!(result.is_err());
    assert!(tracer.flush(ENOUGH));

    let spans = next_spans(&server);
    assert_eq!(
        (&spans[0]["name"], &spans[0]["kind"]),
        (&"Outer".into(), &5.into())
    );
    assert_eq!(
        attribute(&spans[0], "error.type").unwrap(),
        "core::fmt::Error"
    );
    assert_eq!(attribute(&spans[0], "db.query.count").unwrap(), "1");
}

#[test]
fn without_a_key_nothing_is_recorded() {
    let tracer = Tracer::new(&TraceConfig::new("", "api"));
    assert!(!tracer.is_on());
    let mut service = TraceLayer::new(tracer.clone(), matched).layer(App);
    run(async {
        service.call(get("/orders/1/fails")).await.unwrap();
        let job: Result<(), Infallible> = tracer
            .trace_job("Job", async {
                assert_eq!(report_error("AnError"), None);
                Ok(())
            })
            .await;
        job.unwrap();
    });
    assert!(tracer.flush(Duration::ZERO));
}

#[test]
fn a_server_that_does_not_answer_never_holds_up_the_application() {
    // It accepts connections, because the system does, and never answers.
    let silent = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let base_url = format!("http://{}", silent.local_addr().unwrap());
    let config = TraceConfig::new(key(), "api")
        .with_base_url(base_url)
        .with_sample(1.0);
    let tracer = Tracer::new(&config);
    let mut service = TraceLayer::new(tracer.clone(), matched).layer(App);
    let start = Instant::now();
    run(async {
        for _ in 0..200 {
            service.call(get("/orders/1")).await.unwrap();
        }
    });
    assert!(start.elapsed() < Duration::from_secs(2));
    assert!(!tracer.flush(Duration::ZERO));
    // One try of two seconds, and then a pause: the other traces are dropped.
    assert!(tracer.flush(ENOUGH));
}
