//! Sending events and raw lines with the caller's own credential, and the checks on the answers.

use serde::{Deserialize, Serialize};

use crate::api_path::api_path;
use crate::client::{CustdClient, IDEMPOTENCY_KEY, decode};
use crate::transport::Method;
use crate::{
    Error, EventEnvelope, EventIngestReceipt, RawIngestResult, Result, SendEventsRequest,
    SendEventsResponse,
};

/// The page an event happened on.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct PageContext {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub referrer: Option<String>,
}

/// The device an event came from.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct DeviceContext {
    pub r#type: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub os: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub browser: Option<String>,
}

/// Where and on what an event happened.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct EventContext {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub page: Option<PageContext>,
    /// Custd refuses an event without a known device type, such as `server`, `desktop` or `mobile`.
    pub device: DeviceContext,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub locale: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timezone: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ip: Option<String>,
}

/// The source a raw upload belongs to: a data-scope sub-client and resource, set together.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct RawSourceTarget {
    pub sub_client: String,
    pub resource: String,
}

/// Raw lines for one parser. Give an `idempotency_key` (`<unix-milliseconds>:<uuid-v4>`) to make
/// a retry safe: the server answers a repeat with the first result.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct RawIngestRequest {
    pub content: String,
    pub parser_uuid: String,
    pub target: Option<RawSourceTarget>,
    pub idempotency_key: Option<String>,
}

impl CustdClient {
    /// Send one event. A receipt that does not acknowledge this event is an error.
    pub fn send_event(&self, event: &EventEnvelope) -> Result<EventIngestReceipt> {
        let receipt: EventIngestReceipt = self.call(Method::Post, "/api/v1/events", Some(event))?;
        check_receipt(&receipt, &event.event_uuid)?;
        Ok(receipt)
    }

    /// Send a batch of events. Every result is checked against the sent events; a partial
    /// failure is returned, not raised, so read `success` and each result.
    pub fn send_events(&self, request: &SendEventsRequest) -> Result<SendEventsResponse> {
        check_batch_size(request.events.len())?;
        let response = self.call(Method::Post, "/api/v1/events/batch", Some(request))?;
        checked_batch(
            request.events.iter().map(|e| e.event_uuid.as_str()),
            response,
        )
    }

    /// Upload raw lines for a parser to turn into events.
    pub fn ingest_raw_lines(&self, request: &RawIngestRequest) -> Result<RawIngestResult> {
        if request.parser_uuid.trim().is_empty() {
            return Err(Error::InvalidInput(
                "raw ingest requires a parser UUID".to_owned(),
            ));
        }
        let target = request.target.as_ref();
        let path = api_path(
            "/api/v1/raw".to_owned(),
            &[
                ("subClient", target.map(|t| t.sub_client.clone())),
                ("resource", target.map(|t| t.resource.clone())),
            ],
            None,
        );
        let mut headers = vec![("X-Parser-UUID", request.parser_uuid.as_str())];
        if let Some(key) = &request.idempotency_key {
            headers.push((IDEMPOTENCY_KEY, key.as_str()));
        }
        let content = Some((
            "text/plain; charset=utf-8",
            request.content.as_bytes().to_vec(),
        ));
        let response = self.send_bytes_with_headers(Method::Post, &path, &headers, content)?;
        decode(&response.body)
    }
}

fn invalid(message: &str) -> Error {
    Error::InvalidResponse(message.to_owned())
}

pub(crate) fn check_receipt(receipt: &EventIngestReceipt, event_uuid: &str) -> Result<()> {
    if receipt.success && receipt.event_uuid == event_uuid {
        Ok(())
    } else {
        Err(invalid(
            "the event answer does not acknowledge the sent event",
        ))
    }
}

pub(crate) fn check_batch_size(events: usize) -> Result<()> {
    if (1..=1000).contains(&events) {
        Ok(())
    } else {
        Err(Error::InvalidInput(
            "a batch holds 1 to 1000 events".to_owned(),
        ))
    }
}

/// Checks every result against the sent events.
pub(crate) fn checked_batch<'a>(
    sent: impl Iterator<Item = &'a str>,
    response: SendEventsResponse,
) -> Result<SendEventsResponse> {
    let mut pending: Vec<&str> = sent.collect();
    if response.results.len() != pending.len() {
        return Err(invalid(
            "the batch answer has a result count that does not match the events",
        ));
    }
    for result in &response.results {
        let Some(index) = pending.iter().position(|uuid| *uuid == result.event_uuid) else {
            return Err(invalid(
                "the batch answer names an unknown or repeated event",
            ));
        };
        pending.swap_remove(index);
        let status_class_ok = if result.success {
            (200..300).contains(&result.status)
        } else {
            (400..600).contains(&result.status)
        };
        if !status_class_ok {
            return Err(invalid(
                "a batch result's status disagrees with its success",
            ));
        }
    }
    if response.success != response.results.iter().all(|result| result.success) {
        return Err(invalid(
            "the batch answer's success disagrees with its results",
        ));
    }
    Ok(response)
}
