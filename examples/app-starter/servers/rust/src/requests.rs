//! Reads requests and answers with JSON. Anything wrong becomes a [`Refusal`].

use std::fmt::Display;

use axum::{
    Extension, Json,
    extract::{FromRequest, FromRequestParts, Path, Request},
    http::{HeaderMap, StatusCode, request::Parts},
    response::{IntoResponse, Response},
};
use custd_sdk::ApplicationPrincipal;
use http_body_util::BodyExt;
use percent_encoding::percent_decode_str;
use serde_json::{Map, Value, json};

const MAX_JSON_BYTES: usize = 1024 * 1024;
pub const MAX_ATTACHMENT_BYTES: usize = 10 * 1024 * 1024;
const MAX_RECEIVED_BYTES: usize = 2 * MAX_ATTACHMENT_BYTES;

/// An error the web app should see, as `{"error": code}`. Its cause is only logged.
#[derive(Debug)]
pub struct Refusal {
    status: StatusCode,
    code: &'static str,
    cause: Option<Cause>,
}

/// Why a request failed. It travels with the response to the one place that logs.
#[derive(Debug, Clone)]
pub struct Cause(pub String);

impl Refusal {
    pub fn new(status: StatusCode, code: &'static str) -> Self {
        Self {
            status,
            code,
            cause: None,
        }
    }

    pub fn bad_request(code: &'static str) -> Self {
        Self::new(StatusCode::BAD_REQUEST, code)
    }

    pub fn not_found() -> Self {
        Self::new(StatusCode::NOT_FOUND, "not_found")
    }

    pub fn failed(status: StatusCode, code: &'static str, cause: impl Display) -> Self {
        Self {
            status,
            code,
            cause: Some(Cause(cause.to_string())),
        }
    }
}

impl From<sqlx::Error> for Refusal {
    fn from(error: sqlx::Error) -> Self {
        Self::failed(StatusCode::INTERNAL_SERVER_ERROR, "internal_error", error)
    }
}

impl IntoResponse for Refusal {
    fn into_response(self) -> Response {
        let mut response = (self.status, Json(json!({ "error": self.code }))).into_response();
        if let Some(cause) = self.cause {
            response.extensions_mut().insert(cause);
        }
        response
    }
}

/// The signed-in person, when they are an administrator.
pub struct Administrator(pub ApplicationPrincipal);

impl<S: Send + Sync> FromRequestParts<S> for Administrator {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Response> {
        let Extension(principal) =
            Extension::<ApplicationPrincipal>::from_request_parts(parts, state)
                .await
                .map_err(IntoResponse::into_response)?;
        if principal.role == "administrator"
            || principal.roles.iter().any(|role| role == "administrator")
        {
            return Ok(Self(principal));
        }
        Err(Refusal::new(StatusCode::FORBIDDEN, "administrator_required").into_response())
    }
}

pub struct TaskId(pub String);

impl<S: Send + Sync> FromRequestParts<S> for TaskId {
    type Rejection = Refusal;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Refusal> {
        match Path::<String>::from_request_parts(parts, state).await {
            Ok(Path(id))
                if id
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') =>
            {
                Ok(Self(id))
            }
            _ => Err(Refusal::not_found()),
        }
    }
}

/// A request body that is one JSON object.
pub struct JsonObject(pub Map<String, Value>);

impl<S: Send + Sync> FromRequest<S> for JsonObject {
    type Rejection = Refusal;

    async fn from_request(request: Request, _state: &S) -> Result<Self, Refusal> {
        let body = read_body(request, MAX_JSON_BYTES).await?;
        serde_json::from_slice(&body)
            .map(Self)
            .map_err(|_| Refusal::bad_request("invalid_json"))
    }
}

/// A request body of any type, up to the attachment limit.
pub struct RawBody(pub Vec<u8>);

impl<S: Send + Sync> FromRequest<S> for RawBody {
    type Rejection = Refusal;

    async fn from_request(request: Request, _state: &S) -> Result<Self, Refusal> {
        read_body(request, MAX_ATTACHMENT_BYTES).await.map(Self)
    }
}

async fn read_body(request: Request, limit: usize) -> Result<Vec<u8>, Refusal> {
    let mut body = request.into_body();
    let mut kept = Vec::new();
    let mut received = 0;
    // A sender only looks for an answer when it has sent everything, so an oversized body is read on and thrown away.
    while received <= MAX_RECEIVED_BYTES
        && let Some(frame) = body.frame().await
    {
        let frame = frame.map_err(|_| Refusal::bad_request("incomplete_body"))?;
        let data = frame.into_data().unwrap_or_default();
        received += data.len();
        if received <= limit {
            kept.extend_from_slice(&data);
        }
    }
    if received > limit {
        return Err(Refusal::new(
            StatusCode::PAYLOAD_TOO_LARGE,
            "payload_too_large",
        ));
    }
    Ok(kept)
}

/// A header's text, or nothing.
pub fn header<'a>(headers: &'a HeaderMap, name: &str) -> &'a str {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
}

pub fn bearer_token(headers: &HeaderMap) -> &str {
    match header(headers, "authorization").split_once(' ') {
        Some((scheme, token)) if scheme.eq_ignore_ascii_case("bearer") => token.trim(),
        _ => "",
    }
}

/// Decodes X-Filename. The web app percent-encodes it, because a header cannot carry every letter.
pub fn filename(headers: &HeaderMap) -> Result<String, Refusal> {
    let name = percent_decode_str(header(headers, "x-filename"))
        .decode_utf8()
        .map_err(|_| Refusal::bad_request("invalid_filename"))?;
    match name.trim() {
        name if name.contains(char::is_control) => Err(Refusal::bad_request("invalid_filename")),
        "" => Ok("attachment.bin".to_owned()),
        name => Ok(name.to_owned()),
    }
}
