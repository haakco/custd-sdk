//! The shared `contract-fixtures/trace-*.json`, which every SDK's tests run.

use std::path::Path;
use std::sync::{Arc, Mutex};

use serde_json::Value;

use super::config::{TraceConfig, sample_from, slow_ms_from};
use super::delivery::{Delivery, Sender};
use super::recorder::{Ending, FinishedTrace, Recorder, Sources, Work, is_health_path};
use super::sql_text::without_values;
use super::trace::{Trace, TraceIds};

const START_NS: u64 = 1_798_621_200_000_000_000;
const MS: u64 = 1_000_000;

fn fixture(name: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join(format!("../contract-fixtures/trace-{name}.json"));
    serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
}

fn list(value: &Value) -> &[Value] {
    value.as_array().unwrap()
}

fn text(value: &Value) -> &str {
    value.as_str().unwrap()
}

fn nanos(value: &Value) -> u64 {
    text(value).parse().unwrap()
}

fn key() -> String {
    format!("site_tk_{}", "a".repeat(48))
}

/// What the recorder reads from the outside, set by a test.
struct Outside {
    now_ns: u64,
    random: f64,
    /// Empty means that any id will do.
    new_ids: Vec<String>,
}

struct Rig {
    outside: Arc<Mutex<Outside>>,
    recorder: Arc<Recorder>,
}

impl Rig {
    fn new(config: &TraceConfig) -> Self {
        let outside = Arc::new(Mutex::new(Outside {
            now_ns: START_NS,
            random: 0.0,
            new_ids: Vec::new(),
        }));
        let (clock, random, ids) = (outside.clone(), outside.clone(), outside.clone());
        let sources = Sources {
            now_ns: Box::new(move || clock.lock().unwrap().now_ns),
            random: Box::new(move || Some(random.lock().unwrap().random)),
            new_id: Box::new(move |bytes| {
                let mut outside = ids.lock().unwrap();
                if outside.new_ids.is_empty() {
                    return Some("ab".repeat(bytes));
                }
                let id = outside.new_ids.remove(0);
                assert_eq!(id.len(), bytes * 2);
                Some(id)
            }),
        };
        Self {
            outside,
            recorder: Arc::new(Recorder::new(config, sources).unwrap()),
        }
    }

    fn with_defaults() -> Self {
        Self::new(&TraceConfig::new(key(), "api"))
    }

    fn start(&self) -> Trace {
        self.recorder.start(None).unwrap()
    }

    fn set_now(&self, now_ns: u64) {
        self.outside.lock().unwrap().now_ns = now_ns;
    }

    fn set_random(&self, random: f64) {
        self.outside.lock().unwrap().random = random;
    }

    fn finish(&self, trace: Trace, work: Work, ending: Ending) -> Option<FinishedTrace> {
        self.recorder.finish(trace, work, ending)
    }

    fn spans(&self, finished: Option<&FinishedTrace>) -> Vec<Value> {
        finished.map_or_else(Vec::new, |finished| {
            let delivery = self.recorder.delivery(finished).unwrap();
            let body: Value = serde_json::from_str(&delivery.body).unwrap();
            list(&body["resourceSpans"][0]["scopeSpans"][0]["spans"]).to_vec()
        })
    }
}

fn get(route: Option<&str>) -> Work {
    request("GET", route)
}

fn request(method: &str, route: Option<&str>) -> Work {
    Work::Request {
        method: method.to_owned(),
        route: route.map(str::to_owned),
    }
}

fn attribute<'a>(span: &'a Value, key: &str) -> Option<&'a Value> {
    let found = list(&span["attributes"])
        .iter()
        .find(|attribute| attribute["key"] == key)?;
    found["value"].as_object().unwrap().values().next()
}

#[test]
fn query_text_has_no_values() {
    for case in list(&fixture("sql")["cases"]) {
        assert_eq!(
            without_values(text(&case["system"]), text(&case["sql"])),
            text(&case["expected"]),
            "{}",
            case["name"]
        );
    }
}

#[test]
fn query_text_follows_the_php_patterns_where_the_fixtures_are_silent() {
    for (system, sql, expected) in [
        ("postgresql", "select u&'secret' , n'x'", "select ? , ?"),
        ("postgresql", "select \"never ends, secret", "select ?"),
        ("mysql", "select `never ends, secret", "select ?"),
        ("mysql", "select 'secret\\", "select ?"),
        ("postgresql", "select e'secret\\", "select ?"),
        ("postgresql", "select 'é secret' as é", "select ? as é"),
        (
            "postgresql",
            "select a::int, b%s, $1",
            "select a::int, b%s, ?",
        ),
        ("postgresql", "select begin(1)", "select begin(?)"),
        ("postgresql", "\0 select 1 \0", "select ?"),
        ("postgresql", "", ""),
    ] {
        assert_eq!(without_values(system, sql), expected, "{sql}");
    }
}

#[test]
fn settings() {
    let fixture = fixture("settings");
    for case in list(&fixture["sample"]) {
        let sample = sample_from(case["value"].as_str());
        assert!(
            (sample - case["expected"].as_f64().unwrap()).abs() < 1e-9,
            "{case}"
        );
    }
    for case in list(&fixture["slowMs"]) {
        let slow_ms = slow_ms_from(case["value"].as_str());
        assert_eq!(Some(slow_ms), case["expected"].as_u64(), "{case}");
    }
    for case in list(&fixture["keys"]) {
        let config = TraceConfig::from_env_with("api", |name| {
            (name == "CUSTD_TRACE_KEY")
                .then(|| case["value"].as_str().map(str::to_owned))
                .flatten()
        });
        let recorder = Recorder::new(&config, Sources::system());
        assert_eq!(Some(recorder.is_some()), case["valid"].as_bool(), "{case}");
        let is_malformed =
            case["valid"] == false && case["value"].as_str().is_some_and(|key| !key.is_empty());
        let expected = is_malformed.then(|| text(&fixture["invalidWarning"]));
        assert_eq!(config.warning(), expected, "{case}");
    }
    let elsewhere = TraceConfig::new(key(), "api").with_base_url("http://custd.example.test");
    assert_eq!(elsewhere.warning(), fixture["invalidWarning"].as_str());
}

#[test]
fn the_environment_gives_every_setting() {
    let config = TraceConfig::from_env_with("api", |name| {
        let value = match name {
            "CUSTD_TRACE_KEY" => key(),
            "CUSTD_TRACE_SAMPLE" => "0.5".to_owned(),
            "CUSTD_TRACE_SLOW_MS" => "250".to_owned(),
            "CUSTD_API_URL" => "http://localhost:8120".to_owned(),
            "CUSTD_ENV" => " staging ".to_owned(),
            _ => return None,
        };
        Some(value)
    });
    assert_eq!(config.base_url, "http://localhost:8120");
    assert_eq!(config.environment.as_deref(), Some("staging"));
    assert_eq!((config.sample, config.slow_ms), (0.5, 250));

    let config = TraceConfig::from_env_with("api", |_| None);
    assert_eq!(config.base_url, "https://custd.com");
    assert_eq!(config.environment.as_deref(), Some("production"));
}

#[test]
fn the_key_goes_only_to_the_origin_of_a_safe_server() {
    for base_url in [
        "http://custd.example.test",
        "https://user@custd.example.test",
        "https://custd.example.test/path",
        "https://custd.example.test?query",
        "not a url",
    ] {
        let config = TraceConfig::new(key(), "api").with_base_url(base_url);
        assert!(
            Recorder::new(&config, Sources::system()).is_none(),
            "{base_url}"
        );
    }
    let shown = format!("{:?}", TraceConfig::new(key(), "api"));
    assert!(!shown.contains("site_tk_"), "{shown}");
}

#[test]
fn a_malformed_release_or_commit_is_left_out() {
    let config = TraceConfig::new(key(), "api")
        .with_release("not a release")
        .with_commit("not a commit");
    let rig = Rig::new(&config);
    let finished = rig.finish(rig.start(), get(None), Ending::Answered(200));
    let body = rig.recorder.delivery(&finished.unwrap()).unwrap().body;
    assert!(!body.contains("service.version"), "{body}");
    assert!(!body.contains("vcs.ref"), "{body}");
}

#[test]
fn which_traces_are_sent() {
    for case in list(&fixture("decisions")["cases"]) {
        let config = TraceConfig::new(key(), "api")
            .with_sample(case["sample"].as_f64().unwrap())
            .with_slow_ms(case["slowMs"].as_u64().unwrap());
        let rig = Rig::new(&config);
        rig.set_random(case["random"].as_f64().unwrap());
        let mut trace = rig.start();
        rig.recorder
            .record_query(&mut trace, "sqlite", "select 1", MS);
        rig.set_now(START_NS + case["durationMs"].as_u64().unwrap() * MS);
        if case["errorReported"] == true {
            let ids = rig.recorder.report_error(&mut trace, "AnError");
            assert_eq!(ids.as_ref(), Some(&trace.ids), "{case}");
        }
        let has_failed = case["failed"] == true || case["statusCode"].as_u64() >= Some(500);
        let (work, ending) = if case["kind"] == "job" {
            let name = "SendInvoice".to_owned();
            let ending = if has_failed {
                Ending::Failed("AnError")
            } else {
                Ending::Done
            };
            (Work::Job { name }, ending)
        } else {
            let status = u16::try_from(case["statusCode"].as_u64().unwrap()).unwrap();
            (get(Some("/")), Ending::Answered(status))
        };
        let finished = rig.finish(trace, work, ending);

        let expected = &case["expected"];
        assert_eq!(finished.is_some(), expected["sent"] == true, "{case}");
        let spans = rig.spans(finished.as_ref());
        if let Some(root) = spans.first() {
            assert_eq!(root.get("status").is_some(), has_failed, "{case}");
        }
        for span in &spans {
            assert_eq!(
                attribute(span, "custd.trace.kept").and_then(Value::as_str),
                expected["kept"].as_str(),
                "{case}"
            );
        }
    }
}

#[test]
fn one_process_keeps_a_bounded_number_of_traces_a_minute() {
    let rig = Rig::with_defaults();
    for step in list(&fixture("decisions")["keptPerMinute"]["steps"]) {
        rig.set_now(START_NS + step["atMs"].as_u64().unwrap() * MS);
        rig.set_random(step["random"].as_f64().unwrap());
        let mut sent = 0;
        for _ in 0..step["count"].as_u64().unwrap() {
            let mut trace = rig.start();
            let may_be_sent = rig.recorder.report_error(&mut trace, "AnError").is_some();
            let is_sent = rig
                .finish(trace, get(None), Ending::Answered(500))
                .is_some();
            assert_eq!(may_be_sent, is_sent, "{step}");
            sent += u64::from(is_sent);
        }
        assert_eq!(Some(sent), step["expectedSent"].as_u64(), "{step}");
    }
}

#[test]
fn requests_that_run_together_share_the_limit_without_a_lost_link() {
    let rig = Rig::with_defaults();
    rig.set_random(0.5);
    let mut running: Vec<Trace> = (0..130).map(|_| rig.start()).collect();
    let linked: Vec<bool> = running
        .iter_mut()
        .map(|trace| rig.recorder.report_error(trace, "AnError").is_some())
        .collect();
    let sent: Vec<bool> = running
        .into_iter()
        .map(|trace| {
            rig.finish(trace, get(None), Ending::Answered(500))
                .is_some()
        })
        .collect();
    assert_eq!(linked, sent);
    assert_eq!(sent.iter().filter(|is_sent| **is_sent).count(), 120);
}

#[test]
fn the_longest_queries_stay() {
    let fixture = fixture("span-limit");
    let rig = Rig::with_defaults();
    let mut trace = rig.start();
    for (index, duration) in list(&fixture["queryDurationsMs"]).iter().enumerate() {
        // The place of a query is in its name, which stays in the text.
        let sql = format!("select q{index}");
        rig.recorder
            .record_query(&mut trace, "sqlite", &sql, duration.as_u64().unwrap() * MS);
    }
    let spans = rig.spans(
        rig.finish(trace, get(Some("/")), Ending::Answered(200))
            .as_ref(),
    );

    let expected = &fixture["expected"];
    assert_eq!(Some(spans.len() as u64), fixture["maxSpans"].as_u64());
    assert_eq!(
        text(attribute(&spans[0], "db.query.count").unwrap()),
        expected["queryCount"].to_string()
    );
    assert_eq!(
        attribute(&spans[0], "db.duration_ms").unwrap().as_f64(),
        expected["queryDurationMs"].as_f64()
    );
    let kept: Vec<&str> = spans[1..]
        .iter()
        .map(|span| text(attribute(span, "db.query.text").unwrap()))
        .collect();
    let expected: Vec<String> = list(&expected["keptQueryIndexes"])
        .iter()
        .map(|index| format!("select q{index}"))
        .collect();
    assert_eq!(kept, expected);
}

#[test]
fn health_checks_are_known_by_their_path() {
    let fixture = fixture("health-paths");
    for path in list(&fixture["skipped"]) {
        assert!(is_health_path(text(path)), "{path}");
    }
    for path in list(&fixture["traced"]) {
        assert!(!is_health_path(text(path)), "{path}");
    }
}

#[test]
fn the_callers_trace_goes_on() {
    for case in list(&fixture("parent")["cases"]) {
        let expected = case["expected"].as_object().map(|expected| TraceIds {
            trace_id: text(&expected["traceId"]).to_owned(),
            span_id: text(&expected["parentSpanId"]).to_owned(),
        });
        let caller = case["header"].as_str().and_then(TraceIds::from_traceparent);
        assert_eq!(caller, expected, "{}", case["name"]);
    }
}

fn whole_request_config(settings: &Value) -> TraceConfig {
    let mut config = TraceConfig::new(text(&settings["key"]), text(&settings["serviceName"]))
        .with_base_url(text(&settings["baseUrl"]))
        .with_sample(settings["sample"].as_f64().unwrap())
        .with_slow_ms(settings["slowMs"].as_u64().unwrap());
    if let Some(environment) = settings["environment"].as_str() {
        config = config.with_environment(environment);
    }
    if let Some(release) = settings["release"].as_str() {
        config = config.with_release(release);
    }
    if let Some(commit) = settings["commit"].as_str() {
        config = config.with_commit(commit);
    }
    config
}

/// The fixture's error types are PHP classes; the recorder takes names that are part of the program.
fn error_type(value: &Value) -> Option<&'static str> {
    match value.as_str()? {
        "App\\Exceptions\\PaymentFailed" => Some("App\\Exceptions\\PaymentFailed"),
        "RuntimeException" => Some("RuntimeException"),
        other => panic!("add the error type {other}"),
    }
}

fn work_of(case: &Value) -> (Work, Ending) {
    if let Some(job) = case["job"].as_object() {
        let name = text(&job["name"]).to_owned();
        let ending = match error_type(&job["errorType"]) {
            Some(name) if job["failed"] == true => Ending::Failed(name),
            _ => Ending::Done,
        };
        return (Work::Job { name }, ending);
    }
    let wanted = &case["request"];
    let status = u16::try_from(wanted["statusCode"].as_u64().unwrap()).unwrap();
    let ending = match error_type(&wanted["errorType"]) {
        Some(name) => {
            assert_eq!(status, 500);
            Ending::Failed(name)
        }
        None => Ending::Answered(status),
    };
    (
        request(text(&wanted["method"]), wanted["route"].as_str()),
        ending,
    )
}

/// The same value with every whole number written one way, because JSON does not tell 600 from 600.0.
fn numbers_by_value(value: &Value) -> Value {
    match value {
        Value::Number(number) => Value::from(number.as_f64().unwrap()),
        Value::Array(items) => items.iter().map(numbers_by_value).collect(),
        Value::Object(fields) => fields
            .iter()
            .map(|(name, field)| (name.clone(), numbers_by_value(field)))
            .collect::<serde_json::Map<_, _>>()
            .into(),
        other => other.clone(),
    }
}

#[test]
fn the_whole_request() {
    for case in list(&fixture("request")["cases"]) {
        let rig = Rig::new(&whole_request_config(&case["config"]));
        {
            let mut outside = rig.outside.lock().unwrap();
            outside.random = case["random"].as_f64().unwrap();
            outside.now_ns = nanos(&case["startTimeUnixNano"]);
            outside.new_ids = list(&case["newIds"])
                .iter()
                .map(|id| text(id).to_owned())
                .collect();
        }
        let mut trace = rig.recorder.start(case["traceparent"].as_str()).unwrap();
        for query in list(&case["queries"]) {
            let end_ns = nanos(&query["endTimeUnixNano"]);
            rig.set_now(end_ns);
            rig.recorder.record_query(
                &mut trace,
                text(&query["system"]),
                text(&query["sql"]),
                end_ns - nanos(&query["startTimeUnixNano"]),
            );
        }
        rig.set_now(nanos(&case["endTimeUnixNano"]));
        let (work, ending) = work_of(case);
        let finished = rig.finish(trace, work, ending).unwrap();
        let delivery = rig.recorder.delivery(&finished).unwrap();

        let expected = &case["expected"];
        assert!(rig.outside.lock().unwrap().new_ids.is_empty());
        assert_eq!(delivery.url, text(&expected["url"]));
        assert_eq!(
            delivery.authorization,
            text(&expected["headers"]["Authorization"])
        );
        let body: Value = serde_json::from_str(&delivery.body).unwrap();
        assert_eq!(
            numbers_by_value(&body),
            numbers_by_value(&expected["body"]),
            "{}",
            case["name"]
        );
        for forbidden in list(&case["mustNotContain"]) {
            assert!(!delivery.body.contains(text(forbidden)), "{forbidden}");
        }
    }
}

#[test]
fn a_clock_that_is_set_back_still_gives_a_valid_span() {
    let rig = Rig::with_defaults();
    let trace = rig.start();
    rig.set_now(START_NS - 5_000 * MS);
    let spans = rig.spans(rig.finish(trace, get(None), Ending::Answered(200)).as_ref());
    assert_eq!(spans[0]["startTimeUnixNano"], spans[0]["endTimeUnixNano"]);
}

#[test]
fn a_query_is_cut_between_characters() {
    let rig = Rig::with_defaults();
    let mut trace = rig.start();
    let sql = format!("select '{}", "é".repeat(5_000));
    rig.recorder.record_query(&mut trace, "sqlite", &sql, MS);
    let spans = rig.spans(rig.finish(trace, get(None), Ending::Answered(200)).as_ref());
    assert_eq!(attribute(&spans[1], "db.query.text").unwrap(), "select ?");
}

#[test]
fn nothing_is_sent_for_a_while_after_a_failed_send() {
    let rig = Rig::with_defaults();
    let answer: Arc<Mutex<Option<u16>>> = Arc::default();
    let attempts = Arc::new(Mutex::new(0));
    let (given, counted) = (answer.clone(), attempts.clone());
    let mut sender = Sender::new(
        rig.recorder.clone(),
        Box::new(move |_: &Delivery| {
            *counted.lock().unwrap() += 1;
            *given.lock().unwrap()
        }),
    );
    for step in list(&fixture("send-pause")["steps"]) {
        rig.set_now(START_NS);
        let finished = rig
            .finish(rig.start(), get(None), Ending::Answered(200))
            .unwrap();
        rig.set_now(START_NS + step["atMs"].as_u64().unwrap() * MS);
        *answer.lock().unwrap() = step["answer"]
            .as_u64()
            .map(|status| u16::try_from(status).unwrap());
        let before = *attempts.lock().unwrap();
        sender.send(&finished);
        let is_attempted = *attempts.lock().unwrap() > before;
        assert_eq!(is_attempted, step["expectedAttempted"] == true, "{step}");
    }
}
