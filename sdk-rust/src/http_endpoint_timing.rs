//! Bounded server-side HTTP endpoint timing event builder and sender.

use std::collections::BTreeMap;
use std::time::{SystemTime, UNIX_EPOCH};

use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};

use crate::Result;
use crate::client::CustdClient;
use crate::error::Error;
use crate::ingest::{DeviceContext, EventContext, EventEnvelope, EventIngestReceipt};

pub const HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG: &str = "http-endpoint-timing";
pub const HTTP_ENDPOINT_TIMING_SCHEMA_VERSION: &str = "1.0.0";
pub const HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH: usize = 100;
pub const HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH: usize = 256;
pub const HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH: usize = 40;

const ENVIRONMENT_LABEL_KEY: &str = "custd.environment";

/// HTTP method values accepted by the `http-endpoint-timing` schema.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum HttpEndpointTimingMethod {
    Get,
    Head,
    Post,
    Put,
    Patch,
    Delete,
    Options,
}

impl HttpEndpointTimingMethod {
    pub fn parse(method: &str) -> Result<Self> {
        match method.trim().to_ascii_uppercase().as_str() {
            "GET" => Ok(Self::Get),
            "HEAD" => Ok(Self::Head),
            "POST" => Ok(Self::Post),
            "PUT" => Ok(Self::Put),
            "PATCH" => Ok(Self::Patch),
            "DELETE" => Ok(Self::Delete),
            "OPTIONS" => Ok(Self::Options),
            _ => Err(Error::InvalidInput(format!(
                "unsupported http endpoint timing method {method:?}"
            ))),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Get => "GET",
            Self::Head => "HEAD",
            Self::Post => "POST",
            Self::Put => "PUT",
            Self::Patch => "PATCH",
            Self::Delete => "DELETE",
            Self::Options => "OPTIONS",
        }
    }
}

/// Bounded HTTP status class values accepted by the `http-endpoint-timing` schema.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum HttpEndpointTimingStatusClass {
    #[serde(rename = "1xx")]
    OneXx,
    #[serde(rename = "2xx")]
    TwoXx,
    #[serde(rename = "3xx")]
    ThreeXx,
    #[serde(rename = "4xx")]
    FourXx,
    #[serde(rename = "5xx")]
    FiveXx,
    #[serde(rename = "other")]
    Other,
}

impl HttpEndpointTimingStatusClass {
    pub fn from_status_code(status_code: u16) -> Self {
        match status_code {
            100..=199 => Self::OneXx,
            200..=299 => Self::TwoXx,
            300..=399 => Self::ThreeXx,
            400..=499 => Self::FourXx,
            500..=599 => Self::FiveXx,
            _ => Self::Other,
        }
    }

    pub fn parse(status_class: &str) -> Result<Self> {
        match status_class.trim() {
            "1xx" => Ok(Self::OneXx),
            "2xx" => Ok(Self::TwoXx),
            "3xx" => Ok(Self::ThreeXx),
            "4xx" => Ok(Self::FourXx),
            "5xx" => Ok(Self::FiveXx),
            "other" => Ok(Self::Other),
            _ => Err(Error::InvalidInput(format!(
                "invalid http endpoint timing statusClass {status_class:?}"
            ))),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::OneXx => "1xx",
            Self::TwoXx => "2xx",
            Self::ThreeXx => "3xx",
            Self::FourXx => "4xx",
            Self::FiveXx => "5xx",
            Self::Other => "other",
        }
    }
}

/// Maps an HTTP status code to its bounded `statusClass` value.
pub fn status_class_from_code(status_code: u16) -> HttpEndpointTimingStatusClass {
    HttpEndpointTimingStatusClass::from_status_code(status_code)
}

/// Validates and bounds a route template so raw URLs, query strings, and fragments never ship.
pub fn sanitize_endpoint_timing_route(route: &str) -> Result<String> {
    let trimmed = route.trim();
    if trimmed.is_empty() {
        return Err(Error::InvalidInput(
            "http endpoint timing route is required".to_owned(),
        ));
    }
    if trimmed.contains("://") {
        return Err(Error::InvalidInput(
            "http endpoint timing route must be a bounded route template, not a full URL"
                .to_owned(),
        ));
    }
    let cut = trimmed.find(['?', '#']).unwrap_or(trimmed.len());
    let stripped = trimmed[..cut].trim();
    if stripped.is_empty() {
        return Err(Error::InvalidInput(
            "http endpoint timing route is empty after stripping query/fragment".to_owned(),
        ));
    }
    Ok(stripped
        .chars()
        .take(HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH)
        .collect())
}

/// Schema-validated payload for `http-endpoint-timing` (`1.0.0`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpEndpointTimingPayload {
    pub service: String,
    pub method: HttpEndpointTimingMethod,
    pub route: String,
    pub status_class: HttpEndpointTimingStatusClass,
    pub duration_ms: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub db_queries: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub db_duration_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slowest_query_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub occurred_at: Option<String>,
}

/// Builder input for a server-side `http-endpoint-timing` observation.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HttpEndpointTimingInput {
    pub company_slug: Option<String>,
    pub environment: Option<String>,
    pub service: String,
    pub method: String,
    pub route: String,
    pub status_code: Option<u16>,
    pub status_class: Option<String>,
    pub duration_ms: i64,
    pub db_queries: Option<i64>,
    pub db_duration_ms: Option<i64>,
    pub slowest_query_ms: Option<i64>,
    pub occurred_at: Option<String>,
}

impl HttpEndpointTimingInput {
    pub fn new(
        service: impl Into<String>,
        method: impl Into<String>,
        route: impl Into<String>,
        status_code: u16,
        duration_ms: i64,
    ) -> Self {
        Self {
            company_slug: None,
            environment: None,
            service: service.into(),
            method: method.into(),
            route: route.into(),
            status_code: Some(status_code),
            status_class: None,
            duration_ms,
            db_queries: None,
            db_duration_ms: None,
            slowest_query_ms: None,
            occurred_at: None,
        }
    }

    pub fn with_company_slug(mut self, company_slug: impl Into<String>) -> Self {
        self.company_slug = Some(company_slug.into());
        self
    }

    pub fn with_environment(mut self, environment: impl Into<String>) -> Self {
        self.environment = Some(environment.into());
        self
    }

    pub fn with_status_class(mut self, status_class: impl Into<String>) -> Self {
        self.status_class = Some(status_class.into());
        self
    }

    pub fn with_db_queries(mut self, db_queries: i64) -> Self {
        self.db_queries = Some(db_queries);
        self
    }

    pub fn with_db_duration_ms(mut self, db_duration_ms: i64) -> Self {
        self.db_duration_ms = Some(db_duration_ms);
        self
    }

    pub fn with_slowest_query_ms(mut self, slowest_query_ms: i64) -> Self {
        self.slowest_query_ms = Some(slowest_query_ms);
        self
    }

    pub fn with_occurred_at(mut self, occurred_at: impl Into<String>) -> Self {
        self.occurred_at = Some(occurred_at.into());
        self
    }

    pub fn build_payload(&self) -> Result<HttpEndpointTimingPayload> {
        let service = self.service.trim();
        if service.is_empty() {
            return Err(Error::InvalidInput(
                "http endpoint timing service is required".to_owned(),
            ));
        }
        if service.chars().count() > HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH {
            return Err(Error::InvalidInput(format!(
                "http endpoint timing service exceeds {HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH} characters"
            )));
        }

        let method = HttpEndpointTimingMethod::parse(&self.method)?;
        let route = sanitize_endpoint_timing_route(&self.route)?;
        let status_class = match self
            .status_class
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            Some(explicit) => HttpEndpointTimingStatusClass::parse(explicit)?,
            None => match self.status_code {
                Some(code) => HttpEndpointTimingStatusClass::from_status_code(code),
                None => {
                    return Err(Error::InvalidInput(
                        "http endpoint timing requires status_code or status_class".to_owned(),
                    ));
                }
            },
        };

        let duration_ms = non_negative_u64(self.duration_ms, "duration_ms")?;
        let db_queries = self
            .db_queries
            .map(|v| non_negative_u64(v, "db_queries"))
            .transpose()?;
        let db_duration_ms = self
            .db_duration_ms
            .map(|v| non_negative_u64(v, "db_duration_ms"))
            .transpose()?;
        let slowest_query_ms = self
            .slowest_query_ms
            .map(|v| non_negative_u64(v, "slowest_query_ms"))
            .transpose()?;

        let occurred_at = self
            .occurred_at
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| {
                if s.chars().count() > HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH {
                    Err(Error::InvalidInput(format!(
                        "http endpoint timing occurredAt exceeds {HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH} characters"
                    )))
                } else {
                    Ok(s.to_owned())
                }
            })
            .transpose()?;

        Ok(HttpEndpointTimingPayload {
            service: service.to_owned(),
            method,
            route,
            status_class,
            duration_ms,
            db_queries,
            db_duration_ms,
            slowest_query_ms,
            occurred_at,
        })
    }

    pub fn build_event(&self) -> Result<EventEnvelope> {
        let payload = self.build_payload()?;
        let serialized_payload = serde_json::to_value(&payload)
            .map_err(|err| Error::InvalidInput(format!("serialize payload: {err}")))?;
        let timestamp = payload
            .occurred_at
            .clone()
            .unwrap_or_else(current_rfc3339_utc);

        let mut labels = BTreeMap::new();
        if let Some(env) = self
            .environment
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            labels.insert(ENVIRONMENT_LABEL_KEY.to_owned(), env.to_owned());
        }

        let company_slug = self
            .company_slug
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned);

        Ok(EventEnvelope {
            event_uuid: random_uuid_v4()?,
            event_type_slug: HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG.to_owned(),
            schema_version: HTTP_ENDPOINT_TIMING_SCHEMA_VERSION.to_owned(),
            timestamp,
            session_id: random_uuid_v4()?,
            anonymous_id: random_uuid_v4()?,
            user_uuid: None,
            company_slug,
            labels,
            context: EventContext {
                device: Some(DeviceContext {
                    r#type: "server".to_owned(),
                    os: None,
                    browser: None,
                }),
                ..EventContext::default()
            },
            payload: serialized_payload,
        })
    }
}

impl CustdClient {
    /// Builds and sends one bounded `http-endpoint-timing` observation.
    pub fn record_http_endpoint_timing(
        &self,
        input: &HttpEndpointTimingInput,
    ) -> Result<EventIngestReceipt> {
        let envelope = input.build_event()?;
        self.send_event(&envelope)
    }
}

fn non_negative_u64(value: i64, field: &str) -> Result<u64> {
    u64::try_from(value).map_err(|_| {
        Error::InvalidInput(format!("http endpoint timing {field} must be non-negative"))
    })
}

fn random_uuid_v4() -> Result<String> {
    let mut bytes = [0u8; 16];
    SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| Error::Transport("uuid randomness unavailable".to_owned()))?;
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    Ok(format!(
        "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        bytes[0],
        bytes[1],
        bytes[2],
        bytes[3],
        bytes[4],
        bytes[5],
        bytes[6],
        bytes[7],
        bytes[8],
        bytes[9],
        bytes[10],
        bytes[11],
        bytes[12],
        bytes[13],
        bytes[14],
        bytes[15],
    ))
}

fn current_rfc3339_utc() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;
    let (year, month, day) = civil_from_days(days);
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}

// Howard Hinnant's civil-from-days algorithm (UTC proleptic Gregorian calendar).
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + i64::from(m <= 2);
    (year, m as u32, d as u32)
}
