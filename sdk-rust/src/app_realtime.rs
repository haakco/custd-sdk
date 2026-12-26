//! App realtime live updates server routes (`/api/v1/realtime/environments/{environmentId}/...`).
//!
//! The app server publishes channel revision changes and mints short-lived
//! listen-only grants for its clients. Clients subscribe on Custd's realtime
//! WebSocket using those grants and refetch from the app's own API when told.

use std::fmt;
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path, path_value};
use crate::client::CustdClient;
use crate::transport::Method;

/// Default timeout for [`CustdClient::publish_app_realtime_changes`] so publishing never blocks
/// an app's own write path.
pub const APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT: Duration = Duration::from_secs(2);

/// Health state of an app's realtime live updates.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AppRealtimeState {
    #[serde(rename = "idle")]
    Idle,
    #[serde(rename = "live")]
    Live,
    #[serde(rename = "limited")]
    Limited,
    #[serde(rename = "unavailable")]
    Unavailable,
}

impl AppRealtimeState {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Idle => "idle",
            Self::Live => "live",
            Self::Limited => "limited",
            Self::Unavailable => "unavailable",
        }
    }
}

/// One channel revision change published by the app server (`revision > 0`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRealtimeChange {
    pub channel: String,
    pub revision: i64,
}

/// 1 to 100 channel changes published together.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRealtimePublishBatch {
    pub changes: Vec<AppRealtimeChange>,
}

/// Number of changes accepted by the server (`202`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRealtimePublishResult {
    pub accepted: i64,
}

/// Request for a short-lived listen-only grant (1 to 16 channels, 60 to 900 seconds).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRealtimeGrantRequest {
    pub channels: Vec<String>,
    pub ttl_seconds: u32,
}

/// Opaque listen-only grant handed to a browser or native client.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRealtimeGrant {
    pub token: String,
    /// RFC 3339 timestamp when the grant expires.
    pub expires_at: String,
}

impl fmt::Debug for AppRealtimeGrant {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppRealtimeGrant")
            .field("token", &"<redacted>")
            .field("expires_at", &self.expires_at)
            .finish()
    }
}

/// Event counts over the last hour and last 24 hours.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRealtimeWindowCounts {
    pub last_hour: i64,
    #[serde(rename = "last24Hours")]
    pub last_24_hours: i64,
}

/// Active publish, grant and subscription limits for an app environment.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRealtimeLimits {
    pub changes_per_batch: i64,
    pub publish_rate_per_app: i64,
    pub publish_burst_per_app: i64,
    pub publish_rate_per_tenant: i64,
    pub grant_rate_per_app: i64,
    pub channels_per_grant: i64,
    pub min_grant_ttl_seconds: i64,
    pub max_grant_ttl_seconds: i64,
    pub max_channel_subscriptions: i64,
}

/// Visible realtime live-update state for an app environment.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRealtimeStatus {
    pub state: AppRealtimeState,
    /// RFC 3339 timestamp of the last published change; absent when never published.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_published_at: Option<String>,
    pub accepted: AppRealtimeWindowCounts,
    pub rate_limited: AppRealtimeWindowCounts,
    pub refused: AppRealtimeWindowCounts,
    pub connections: i64,
    pub subscriptions: i64,
    pub limits: AppRealtimeLimits,
}

impl CustdClient {
    /// Publish a batch of channel revision changes for the app. Call it with the
    /// app's server credential holding `apps.realtime.publish`. Applies
    /// [`APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT`] so publishing never blocks an app write.
    pub fn publish_app_realtime_changes(
        &self,
        environment_id: &str,
        batch: &AppRealtimePublishBatch,
    ) -> Result<AppRealtimePublishResult> {
        let path = api_path(
            format!(
                "/api/v1/realtime/environments/{}/changes",
                path_value(environment_id)?
            ),
            &[],
            None,
        );
        self.call_with_timeout(
            Method::Post,
            &path,
            Some(batch),
            APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT,
        )
    }

    /// Mint a short-lived listen-only grant for up to 16 channels. Call it with
    /// the app's server credential holding `apps.realtime.publish` and hand the
    /// grant to the client.
    pub fn create_app_realtime_grant(
        &self,
        environment_id: &str,
        request: &AppRealtimeGrantRequest,
    ) -> Result<AppRealtimeGrant> {
        let path = api_path(
            format!(
                "/api/v1/realtime/environments/{}/grants",
                path_value(environment_id)?
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Read visible realtime live-update state for the environment. Callable with an app
    /// server credential holding `apps.realtime.publish` or by a signed-in member
    /// allowed to read the app.
    pub fn get_app_realtime_status(&self, environment_id: &str) -> Result<AppRealtimeStatus> {
        let path = api_path(
            format!(
                "/api/v1/realtime/environments/{}/status",
                path_value(environment_id)?
            ),
            &[],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::transport::{HttpRequest, HttpResponse, HttpStream, Transport, TransportError};
    use std::sync::{Arc, Mutex};

    struct TimeoutRecordingTransport {
        timeouts: Mutex<Vec<Option<Duration>>>,
        body: Vec<u8>,
    }

    impl Transport for TimeoutRecordingTransport {
        fn send(&self, request: &HttpRequest) -> std::result::Result<HttpResponse, TransportError> {
            self.timeouts.lock().unwrap().push(request.timeout);
            Ok(HttpResponse {
                status: 202,
                headers: vec![("content-type".to_owned(), "application/json".to_owned())],
                body: self.body.clone(),
            })
        }

        fn stream(&self, _: &HttpRequest) -> std::result::Result<HttpStream, TransportError> {
            Err(TransportError::Failed("unused".to_owned()))
        }
    }

    #[test]
    fn publish_sets_two_second_request_timeout_while_grant_uses_default() {
        let transport = Arc::new(TimeoutRecordingTransport {
            timeouts: Mutex::new(Vec::new()),
            body: br#"{"accepted":1,"token":"v1.g1","expiresAt":"2026-12-15T18:00:00Z"}"#.to_vec(),
        });
        let mut client = CustdClient::new("http://localhost:8080", "token");
        client.transport = Arc::clone(&transport) as Arc<dyn Transport>;

        let res = client
            .publish_app_realtime_changes(
                "env-1",
                &AppRealtimePublishBatch {
                    changes: vec![AppRealtimeChange {
                        channel: "run.1".to_owned(),
                        revision: 1,
                    }],
                },
            )
            .unwrap();
        assert_eq!(res.accepted, 1);

        let _grant = client
            .create_app_realtime_grant(
                "env-1",
                &AppRealtimeGrantRequest {
                    channels: vec!["run.1".to_owned()],
                    ttl_seconds: 300,
                },
            )
            .unwrap();

        assert_eq!(
            *transport.timeouts.lock().unwrap(),
            vec![Some(APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT), None]
        );
    }
}
