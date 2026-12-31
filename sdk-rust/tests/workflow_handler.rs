//! Every case of contract-fixtures/workflow-handler.json, which all SDKs share.

use std::error::Error as StdError;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use custd_sdk::{
    CUSTD_WORKFLOW_SIGNATURE_HEADER, CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER,
    MemoryWorkflowResultStore, ReviewDecisionCall, WorkflowError, WorkflowHandler,
    WorkflowHandlerConfig, WorkflowRefusal, WorkflowRequest, WorkflowResponse, WorkflowResultStore,
    WorkflowStepAnswer, WorkflowStepCall, WorkflowStepRepeat,
};
use ring::hmac;
use serde_json::{Value, json};

const FIXTURE: &str = include_str!("../../contract-fixtures/workflow-handler.json");

/// The app behind the handler: the call it is given, its results and what it saw.
#[derive(Default)]
struct App {
    results: MemoryWorkflowResultStore,
    seen: Mutex<Seen>,
}

#[derive(Default)]
struct Seen {
    call: Value,
    step_runs: i64,
    decision_runs: i64,
    received: Value,
    errors: usize,
}

impl App {
    fn store_problem(&self, problem: &str) -> Result<(), WorkflowError> {
        if self.seen.lock().unwrap().call["store"] == problem {
            return Err("database is down".into());
        }
        Ok(())
    }

    fn step(&self, call: &WorkflowStepCall) -> Result<WorkflowStepAnswer, WorkflowError> {
        let mut seen = self.seen.lock().unwrap();
        seen.step_runs += 1;
        seen.received = serde_json::to_value(call)?;
        let step = seen.call["step"].clone();
        if let Some(reason) = step["refuse"].as_str() {
            return Err(WorkflowRefusal::new(reason).into());
        }
        if let Some(message) = step["fail"].as_str() {
            return Err(message.into());
        }
        let mut answer: WorkflowStepAnswer = match &step["answer"] {
            Value::Null => WorkflowStepAnswer::default(),
            answer => serde_json::from_value(answer.clone())?,
        };
        if let Some(length) = step["outputTextLength"].as_u64() {
            answer.output = Some(json!("a".repeat(length as usize)));
        }
        if let Some(length) = step["positionTextLength"].as_u64() {
            answer.repeat = Some(WorkflowStepRepeat {
                position: Some(json!("a".repeat(length as usize))),
                after_seconds: None,
            });
        }
        if let Some(length) = step["progressMessageLength"].as_u64() {
            let progress = answer.progress.get_or_insert_default();
            progress.message = Some("a".repeat(length as usize));
        }
        Ok(answer)
    }

    fn decision(&self, call: &ReviewDecisionCall) -> Result<(), WorkflowError> {
        let mut seen = self.seen.lock().unwrap();
        seen.decision_runs += 1;
        seen.received = serde_json::to_value(call)?;
        match seen.call["decisionFails"].as_str() {
            Some(message) => Err(message.into()),
            None => Ok(()),
        }
    }
}

impl WorkflowResultStore for App {
    fn find(&self, repeat_key: &str) -> Result<Option<String>, WorkflowError> {
        self.store_problem("cannot_read")?;
        self.results.find(repeat_key)
    }

    fn save(&self, repeat_key: &str, answer: &str) -> Result<(), WorkflowError> {
        self.store_problem("cannot_save")?;
        self.results.save(repeat_key, answer)
    }
}

fn sign(by: &Value, body: &str, fixture: &Value) -> Option<String> {
    let name = by["secret"].as_str()?;
    let secret = match name {
        "current" => fixture["secret"].as_str()?,
        "previous" => fixture["previousSecret"].as_str()?,
        other => other,
    };
    let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_secs();
    let signed_at = now - by["ageSeconds"].as_u64().unwrap_or_default();
    let body = by["body"].as_str().unwrap_or(body);
    let key = hmac::Key::new(hmac::HMAC_SHA256, secret.as_bytes());
    let tag = hmac::sign(&key, format!("{signed_at}.{body}").as_bytes());
    let digest: String = tag.as_ref().iter().map(|b| format!("{b:02x}")).collect();
    Some(format!("t={signed_at},v1={digest}"))
}

fn handler_for(app: &Arc<App>, case: &Value, fixture: &Value) -> WorkflowHandler {
    let text = |value: &Value| value.as_str().unwrap().to_owned();
    let (step_app, decision_app, error_app) = (app.clone(), app.clone(), app.clone());
    let mut config = WorkflowHandlerConfig {
        secret: text(&fixture["secret"]),
        previous_secret: (case["previousSecret"] == true).then(|| text(&fixture["previousSecret"])),
        results: Some(app.clone()),
        step: Some(Arc::new(move |call| step_app.step(call))),
        decision: Some(Arc::new(move |call| decision_app.decision(call))),
        on_error: Some(Arc::new(move |_: &(dyn StdError + 'static)| {
            error_app.seen.lock().unwrap().errors += 1;
        })),
    };
    match case["without"].as_str() {
        Some("step") => config.step = None,
        Some("decision") => config.decision = None,
        _ => {}
    }
    WorkflowHandler::new(config).unwrap()
}

fn check_call(name: &str, app: &App, handler: &WorkflowHandler, call: &Value, fixture: &Value) {
    {
        let mut seen = app.seen.lock().unwrap();
        seen.call = call.clone();
        seen.errors = 0;
    }
    let body = match call["body"].as_str() {
        Some(body) => body.to_owned(),
        None => " ".repeat(call["bodyBytes"].as_u64().unwrap() as usize),
    };
    let current = json!({ "secret": "current" });
    let by = call.get("signature").unwrap_or(&current);
    let signature = sign(by, &body, fixture);
    let previous_signature = sign(&call["previousSignature"], &body, fixture);
    let response = handler.handle(&WorkflowRequest {
        signature: signature.as_deref(),
        previous_signature: previous_signature.as_deref(),
        body: body.as_bytes(),
    });
    let seen = app.seen.lock().unwrap();
    assert_eq!(
        json!([response.status, seen.step_runs, seen.decision_runs]),
        json!([
            call["response"]["status"],
            call["stepRuns"],
            call["decisionRuns"].as_i64().unwrap_or_default()
        ]),
        "{name}"
    );
    assert_eq!(seen.errors == 1, response.status == 500, "{name}");
    if let Some(received) = call.get("received") {
        assert_eq!(&seen.received, received, "{name}");
    }
    check_body(name, call, &response);
}

fn check_body(name: &str, call: &Value, response: &WorkflowResponse) {
    let answer: Value = serde_json::from_slice(&response.body).unwrap();
    let expected = &call["response"];
    if let Some(body) = expected.get("body") {
        assert_eq!(&answer, body, "{name}");
    }
    if let Some(error) = expected.get("error") {
        assert_eq!(&answer["error"], error, "{name}");
        let message = expected.get("message").unwrap_or(&answer["message"]);
        assert_eq!(&answer["message"], message, "{name}");
    }
    for hidden in [&call["step"]["fail"], &call["decisionFails"]] {
        if let Some(hidden) = hidden.as_str() {
            assert!(!answer.to_string().contains(hidden), "{name}");
        }
    }
}

#[test]
fn every_shared_case() {
    let fixture: Value = serde_json::from_str(FIXTURE).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let app = Arc::new(App::default());
        let handler = handler_for(&app, case, &fixture);
        for call in case["calls"].as_array().unwrap() {
            check_call(
                case["name"].as_str().unwrap(),
                &app,
                &handler,
                call,
                &fixture,
            );
        }
    }
}

#[test]
fn header_names() {
    let fixture: Value = serde_json::from_str(FIXTURE).unwrap();
    let headers = &fixture["headers"];
    assert_eq!(headers["signature"], CUSTD_WORKFLOW_SIGNATURE_HEADER);
    assert_eq!(
        headers["previousSignature"],
        CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER
    );
}

#[test]
fn needs_its_parts() {
    let step = || -> custd_sdk::WorkflowStepFunction {
        Arc::new(|_: &WorkflowStepCall| Ok(WorkflowStepAnswer::default()))
    };
    for (secret, step) in [("s", None), ("s", Some(step())), ("", Some(step()))] {
        let config = WorkflowHandlerConfig {
            secret: secret.to_owned(),
            step,
            ..WorkflowHandlerConfig::default()
        };
        assert!(!format!("{config:?}").contains("\"s\""));
        assert!(WorkflowHandler::new(config).is_err());
    }
}

#[test]
fn normalizes_null_and_empty_fields_before_saving() {
    let fixture: Value = serde_json::from_str(FIXTURE).unwrap();
    let store = Arc::new(MemoryWorkflowResultStore::default());
    let handler = WorkflowHandler::new(WorkflowHandlerConfig {
        secret: fixture["secret"].as_str().unwrap().to_owned(),
        results: Some(store.clone()),
        step: Some(Arc::new(|_: &WorkflowStepCall| {
            Ok(WorkflowStepAnswer {
                output: Some(Value::Null),
                next: Some(String::new()),
                progress: None,
                repeat: Some(WorkflowStepRepeat {
                    position: Some(Value::Null),
                    after_seconds: Some(0),
                }),
            })
        })),
        ..WorkflowHandlerConfig::default()
    })
    .unwrap();
    let body = r#"{"type":"step","repeatKey":"run-1:1","attempt":1,"nextSteps":["end"],"runUuid":"run-1","workflowKey":"wf","workflowVersion":1,"stepKey":"s1","input":{}}"#;
    let sig = sign(&json!({ "secret": "current" }), body, &fixture);
    let response = handler.handle(&WorkflowRequest {
        signature: sig.as_deref(),
        previous_signature: None,
        body: body.as_bytes(),
    });
    assert_eq!(response.status, 200);
    assert_eq!(
        String::from_utf8(response.body).unwrap(),
        r#"{"repeat":{}}"#
    );
    assert_eq!(
        store.find("run-1:1").unwrap().as_deref(),
        Some(r#"{"repeat":{}}"#)
    );
}
