//! Answers the signed calls Custd makes to your app for its durable workflows and app reviews, and
//! downloads what it keeps of them.

use std::collections::HashMap;
use std::error::Error as StdError;
use std::fmt;
use std::io::Write;
use std::sync::{Arc, Mutex, PoisonError};

use ring::hmac;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::api_path::{api_path, path_value};
use crate::uploads::copy_download;
use crate::{CustdClient, Error, Result, ReviewDecision, verify_custd_signature_with_previous};

/// The largest body a call has. Bound your server's body reader to it.
pub const WORKFLOW_MAX_BODY_BYTES: usize = 1 << 20;

const MAX_OUTPUT_BYTES: usize = 64 << 10;
const MAX_POSITION_BYTES: usize = 4 << 10;
const MAX_ANSWER_BYTES: usize = 96 << 10;
const MAX_AFTER_SECONDS: i64 = 24 * 60 * 60;

impl CustdClient {
    /// Streams the environment's workflow definitions and runs into `sink`, one JSON object a line,
    /// and returns the number of bytes. `reference` limits it to the runs about that reference. The
    /// last line has the type `end`: a file without it is not complete.
    pub fn export_workflow_data(
        &self,
        environment_uuid: &str,
        reference: Option<&str>,
        sink: &mut impl Write,
    ) -> Result<u64> {
        self.export_lines("workflows", environment_uuid, reference, sink)
    }

    /// Streams the environment's review types, reviews and decisions into `sink`, one JSON object a
    /// line, and returns the number of bytes. `reference` limits it to the reviews about that
    /// reference. The last line has the type `end`: a file without it is not complete.
    pub fn export_reviews(
        &self,
        environment_uuid: &str,
        reference: Option<&str>,
        sink: &mut impl Write,
    ) -> Result<u64> {
        self.export_lines("reviews", environment_uuid, reference, sink)
    }

    fn export_lines(
        &self,
        area: &str,
        environment_uuid: &str,
        reference: Option<&str>,
        sink: &mut impl Write,
    ) -> Result<u64> {
        let path = api_path(
            format!(
                "/api/v1/{area}/environments/{}/export",
                path_value(environment_uuid)?
            ),
            &[("reference", reference.map(str::to_owned))],
            None,
        );
        copy_download(&mut self.stream_get(&path)?, sink)
    }
}

/// One step of a run that Custd asks your app to do.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowStepCall {
    /// The same for every attempt at this step.
    pub repeat_key: String,
    pub attempt: i64,
    /// The steps the answer may name as `next`. `end` finishes the run.
    pub next_steps: Vec<String>,
    pub run_uuid: String,
    pub workflow_key: String,
    pub workflow_version: i64,
    pub step_key: String,
    /// Your id for what the run is about, when the run was started with one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference: Option<String>,
    /// What the run was started with.
    #[serde(default)]
    pub input: Value,
    /// The output of the last finished call.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous_output: Option<Value>,
    /// What this step last asked to be repeated with.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub position: Option<Value>,
}

/// Tells your app about a decision on one of its reviews.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewDecisionCall {
    /// The same for every attempt to tell you about this decision.
    pub repeat_key: String,
    pub attempt: i64,
    pub environment_uuid: String,
    pub type_key: String,
    pub fingerprint: String,
    /// What the decision was given on. `None` once that review is erased.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference: Option<String>,
    /// True when it counts for everything with this type and fingerprint, whatever the reference.
    pub covers_matching: bool,
    /// Never has `webhook`. Ignore one whose `number` is lower than what you already have for this
    /// review.
    pub decision: ReviewDecision,
}

/// How far a step got. Leave `total` out while you do not know it.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct WorkflowProgress {
    pub done: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub total: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

/// Asks for the same step again, for work done in batches or a result that is not ready.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowStepRepeat {
    /// Any JSON up to 4 KB. The next call receives it. Without one, the position before it stays.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub position: Option<Value>,
    /// Wait this long first, at most a day.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub after_seconds: Option<i64>,
}

/// Says that a step is done, or with `repeat` that it must run again. The default finishes a step
/// that has one next step.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct WorkflowStepAnswer {
    /// Any JSON up to 64 KB. The next step receives it as `previous_output`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output: Option<Value>,
    /// One of the `next_steps` of the call. Required when there are several.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub progress: Option<WorkflowProgress>,
    /// Asks for this step again. Leave `output` and `next` out with it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repeat: Option<WorkflowStepRepeat>,
}

/// Return this error from a step to stop the run at once. Custd shows the reason, at most 500
/// characters, on the run, which then needs attention. After any other error Custd tries the step
/// again.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorkflowRefusal {
    pub reason: String,
}

impl WorkflowRefusal {
    pub fn new(reason: impl Into<String>) -> Self {
        Self {
            reason: reason.into(),
        }
    }
}

impl fmt::Display for WorkflowRefusal {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "custd: workflow step refused: {}", self.reason)
    }
}

impl StdError for WorkflowRefusal {}

/// Any error of your app.
pub type WorkflowError = Box<dyn StdError + Send + Sync>;

/// Remembers what a finished step answered, so a call that Custd repeats does no work twice. Keep
/// it in your app's database, in one table with the repeat key as its primary key. A result is
/// needed until its run is finished.
pub trait WorkflowResultStore: Send + Sync {
    /// The saved answer, or `None` when there is none.
    fn find(&self, repeat_key: &str) -> std::result::Result<Option<String>, WorkflowError>;
    /// Keeps the answer, which is JSON text. When the key already has one, keeps the first and
    /// returns no error.
    fn save(&self, repeat_key: &str, answer: &str) -> std::result::Result<(), WorkflowError>;
}

/// For tests only: it forgets every result when the process stops, and other servers of your app
/// cannot see it.
#[derive(Debug, Default)]
pub struct MemoryWorkflowResultStore {
    answers: Mutex<HashMap<String, String>>,
}

impl WorkflowResultStore for MemoryWorkflowResultStore {
    fn find(&self, repeat_key: &str) -> std::result::Result<Option<String>, WorkflowError> {
        let answers = self.answers.lock().unwrap_or_else(PoisonError::into_inner);
        Ok(answers.get(repeat_key).cloned())
    }

    fn save(&self, repeat_key: &str, answer: &str) -> std::result::Result<(), WorkflowError> {
        let mut answers = self.answers.lock().unwrap_or_else(PoisonError::into_inner);
        answers
            .entry(repeat_key.to_owned())
            .or_insert_with(|| answer.to_owned());
        Ok(())
    }
}

/// Does the work of one step call.
pub type WorkflowStepFunction = Arc<
    dyn Fn(&WorkflowStepCall) -> std::result::Result<WorkflowStepAnswer, WorkflowError>
        + Send
        + Sync,
>;
/// Takes one review decision.
pub type ReviewDecisionFunction =
    Arc<dyn Fn(&ReviewDecisionCall) -> std::result::Result<(), WorkflowError> + Send + Sync>;
/// Hears why something of your app failed.
pub type WorkflowErrorFunction = Arc<dyn Fn(&(dyn StdError + 'static)) + Send + Sync>;

/// Configures a [`WorkflowHandler`].
#[derive(Clone, Default)]
pub struct WorkflowHandlerConfig {
    /// The environment's workflow signing secret.
    pub secret: String,
    /// The secret before it. Set it only while you replace one.
    pub previous_secret: Option<String>,
    /// Required with `step`.
    pub results: Option<Arc<dyn WorkflowResultStore>>,
    /// Does the work of one call within 30 seconds. Use `workflow_key` and `step_key` to choose what
    /// to do.
    pub step: Option<WorkflowStepFunction>,
    /// Takes a decision about one of your app's reviews. The same one can come again, so make it
    /// safe to repeat. Custd tries again after an error.
    pub decision: Option<ReviewDecisionFunction>,
    /// Hears why your step, your decision function or the result store failed. Custd is told only
    /// that it failed.
    pub on_error: Option<WorkflowErrorFunction>,
}

impl fmt::Debug for WorkflowHandlerConfig {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("WorkflowHandlerConfig")
            .field("secret", &"<redacted>")
            .finish_non_exhaustive()
    }
}

/// One call from Custd.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct WorkflowRequest<'a> {
    /// The `X-Custd-Workflow-Signature` header exactly as received.
    pub signature: Option<&'a str>,
    /// The `X-Custd-Workflow-Signature-Previous` header exactly as received.
    pub previous_signature: Option<&'a str>,
    /// The raw request body, before any JSON parsing.
    pub body: &'a [u8],
}

/// The answer to send, with [`WorkflowResponse::HEADERS`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorkflowResponse {
    pub status: u16,
    /// JSON.
    pub body: Vec<u8>,
}

impl WorkflowResponse {
    /// The headers of every answer.
    pub const HEADERS: [(&'static str, &'static str); 2] = [
        ("Content-Type", "application/json"),
        ("Cache-Control", "no-store"),
    ];

    fn json(status: u16, body: &Value) -> Self {
        Self {
            status,
            body: body.to_string().into_bytes(),
        }
    }
}

/// A failure Custd is told about. Its source is only for the app.
#[derive(Debug)]
struct CallFailure {
    status: u16,
    code: &'static str,
    message: String,
    source: Option<WorkflowError>,
}

impl fmt::Display for CallFailure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "custd: workflow call: {}", self.message)
    }
}

impl StdError for CallFailure {
    fn source(&self) -> Option<&(dyn StdError + 'static)> {
        match &self.source {
            Some(source) => Some(source.as_ref()),
            None => None,
        }
    }
}

fn failure(status: u16, code: &'static str, message: &str) -> CallFailure {
    CallFailure {
        status,
        code,
        message: message.to_owned(),
        source: None,
    }
}

fn invalid_request() -> CallFailure {
    failure(
        400,
        "invalid_request",
        "The request is not a workflow call.",
    )
}

fn not_handled() -> CallFailure {
    failure(
        501,
        "not_handled",
        "The app does not take this kind of call.",
    )
}

fn invalid_answer(message: &str) -> CallFailure {
    failure(500, "invalid_answer", message)
}

fn store_failed(source: WorkflowError) -> CallFailure {
    CallFailure {
        source: Some(source),
        ..failure(
            500,
            "result_store_failed",
            "The app could not reach its saved results.",
        )
    }
}

/// Answers the calls Custd makes to your app for its durable workflows and app reviews. It checks
/// the signature, answers the test call that proves the address is yours, and answers a repeated
/// call from the saved result.
///
/// A step can still run twice when your app stops after the work and before the result is saved, or
/// when an earlier attempt is still busy. Make the work itself safe to repeat, or use `repeat_key`
/// as its idempotency key.
#[derive(Debug, Clone)]
pub struct WorkflowHandler {
    config: WorkflowHandlerConfig,
}

impl WorkflowHandler {
    pub fn new(config: WorkflowHandlerConfig) -> Result<Self> {
        if config.secret.is_empty() || (config.step.is_none() && config.decision.is_none()) {
            return Err(Error::InvalidInput(
                "a workflow handler needs the signing secret, and a step or a decision function"
                    .to_owned(),
            ));
        }
        if config.step.is_some() && config.results.is_none() {
            return Err(Error::InvalidInput(
                "a workflow handler with a step needs a result store".to_owned(),
            ));
        }
        Ok(Self { config })
    }

    /// Answers one call. A failure is a response with `{"error", "message"}`.
    pub fn handle(&self, request: &WorkflowRequest<'_>) -> WorkflowResponse {
        match self.answer(request) {
            Ok(body) => WorkflowResponse {
                status: 200,
                body: body.into_bytes(),
            },
            Err(error) => self.fail(error.as_ref()),
        }
    }

    fn fail(&self, error: &(dyn StdError + Send + Sync + 'static)) -> WorkflowResponse {
        if let Some(refusal) = error.downcast_ref::<WorkflowRefusal>() {
            return WorkflowResponse::json(422, &json!({ "reason": refusal.reason }));
        }
        let (status, code, message) = match error.downcast_ref::<CallFailure>() {
            Some(failure) => (failure.status, failure.code, failure.message.as_str()),
            None => (500, "step_failed", "The step failed."),
        };
        if let (500, Some(on_error)) = (status, &self.config.on_error) {
            on_error(error);
        }
        WorkflowResponse::json(status, &json!({ "error": code, "message": message }))
    }

    fn answer(&self, request: &WorkflowRequest<'_>) -> std::result::Result<String, WorkflowError> {
        if request.body.len() > WORKFLOW_MAX_BODY_BYTES {
            return Err(failure(413, "body_too_large", "The request is too large.").into());
        }
        if !verify_custd_signature_with_previous(
            &self.config.secret,
            self.config.previous_secret.as_deref(),
            request.signature.unwrap_or_default(),
            request.previous_signature,
            request.body,
        ) {
            return Err(failure(401, "invalid_signature", "The signature is not valid.").into());
        }
        let call: Value = serde_json::from_slice(request.body).map_err(|_| invalid_request())?;
        match call["type"].as_str() {
            Some("test") => Ok(self.prove(&call["challenge"])?),
            Some("step") => self.once(&typed(call)?),
            Some("review_decision") => Ok(self.decide(&typed(call)?)?),
            _ => Err(invalid_request().into()),
        }
    }

    fn prove(&self, challenge: &Value) -> std::result::Result<String, CallFailure> {
        let challenge = challenge
            .as_str()
            .filter(|challenge| !challenge.is_empty())
            .ok_or_else(invalid_request)?;
        let key = hmac::Key::new(hmac::HMAC_SHA256, self.config.secret.as_bytes());
        let proof: String = hmac::sign(&key, challenge.as_bytes())
            .as_ref()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        Ok(json!({ "proof": proof }).to_string())
    }

    /// Answers from the saved result, or runs the step and saves its answer first.
    fn once(&self, call: &WorkflowStepCall) -> std::result::Result<String, WorkflowError> {
        if call.repeat_key.is_empty()
            || call.next_steps.is_empty()
            || call.next_steps.iter().any(String::is_empty)
            || call.run_uuid.is_empty()
            || call.workflow_key.is_empty()
            || call.step_key.is_empty()
        {
            return Err(invalid_request().into());
        }
        let (Some(step), Some(results)) = (&self.config.step, &self.config.results) else {
            return Err(not_handled().into());
        };
        if let Some(saved) = results.find(&call.repeat_key).map_err(store_failed)? {
            return Ok(saved);
        }
        let answer = encode_answer(&step(call)?, &call.next_steps)?;
        results
            .save(&call.repeat_key, &answer)
            .map_err(store_failed)?;
        Ok(answer)
    }

    fn decide(&self, call: &ReviewDecisionCall) -> std::result::Result<String, CallFailure> {
        if call.repeat_key.is_empty()
            || call.environment_uuid.is_empty()
            || call.type_key.is_empty()
            || call.fingerprint.is_empty()
            || call.decision.decision_uuid.is_empty()
            || call.decision.answer.is_empty()
            || call.decision.decided_at.is_empty()
            || call.decision.review_uuid.is_empty()
            || call.decision.decided_by.id.is_empty()
        {
            return Err(invalid_request());
        }
        let decision = self.config.decision.as_ref().ok_or_else(not_handled)?;
        decision(call).map_err(|error| CallFailure {
            source: Some(error),
            ..failure(500, "decision_failed", "The app did not take the decision.")
        })?;
        Ok("{}".to_owned())
    }
}

fn typed<T: DeserializeOwned>(call: Value) -> std::result::Result<T, CallFailure> {
    serde_json::from_value(call).map_err(|_| invalid_request())
}

/// Refuses an answer Custd would refuse: once saved, every retry would get it again.
fn encode_answer(
    answer: &WorkflowStepAnswer,
    next_steps: &[String],
) -> std::result::Result<String, CallFailure> {
    if let Some(progress) = &answer.progress
        && (progress.done < 0 || progress.total.unwrap_or_default() < 0)
    {
        return Err(invalid_answer("progress counts cannot be negative"));
    }
    if size(answer.output.as_ref()) > MAX_OUTPUT_BYTES {
        return Err(invalid_answer(
            "the output is larger than 64 KB; store the data and send its id",
        ));
    }
    match &answer.repeat {
        Some(repeat) => check_repeat(answer, repeat)?,
        None => check_next(answer.next.as_deref().unwrap_or_default(), next_steps)?,
    }
    let normalized = WorkflowStepAnswer {
        output: answer.output.as_ref().filter(|v| !v.is_null()).cloned(),
        next: answer
            .next
            .as_deref()
            .filter(|next| !next.is_empty())
            .map(str::to_owned),
        progress: answer.progress.clone(),
        repeat: answer.repeat.as_ref().map(|repeat| WorkflowStepRepeat {
            position: repeat.position.as_ref().filter(|v| !v.is_null()).cloned(),
            after_seconds: repeat.after_seconds.filter(|&seconds| seconds > 0),
        }),
    };
    let encoded = serde_json::to_string(&normalized).map_err(|error| CallFailure {
        source: Some(error.into()),
        ..invalid_answer("the answer cannot be written as JSON")
    })?;
    if encoded.len() > MAX_ANSWER_BYTES {
        return Err(invalid_answer("the answer is larger than 96 KB"));
    }
    Ok(encoded)
}

/// Lets an answer leave the next step out only when there is one.
fn check_next(next: &str, next_steps: &[String]) -> std::result::Result<(), CallFailure> {
    if next.is_empty() && next_steps.len() == 1 || next_steps.iter().any(|step| step == next) {
        return Ok(());
    }
    Err(invalid_answer(&format!(
        "next must be one of: {}",
        next_steps.join(", ")
    )))
}

fn check_repeat(
    answer: &WorkflowStepAnswer,
    repeat: &WorkflowStepRepeat,
) -> std::result::Result<(), CallFailure> {
    let has_output = answer
        .output
        .as_ref()
        .is_some_and(|output| !output.is_null());
    if has_output || answer.next.as_ref().is_some_and(|next| !next.is_empty()) {
        return Err(invalid_answer(
            "an answer with repeat has no next and no output",
        ));
    }
    if !(0..=MAX_AFTER_SECONDS).contains(&repeat.after_seconds.unwrap_or_default()) {
        return Err(invalid_answer(&format!(
            "afterSeconds must be 0 to {MAX_AFTER_SECONDS}"
        )));
    }
    if size(repeat.position.as_ref()) > MAX_POSITION_BYTES {
        return Err(invalid_answer("the position is larger than 4 KB"));
    }
    Ok(())
}

fn size(value: Option<&Value>) -> usize {
    value.map_or(0, |value| value.to_string().len())
}
