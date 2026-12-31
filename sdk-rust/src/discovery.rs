//! A hosted app's discovery file, `/.well-known/custd.json` on the app's own origin: where its
//! API is, its public Site key and what it may do. It holds no secret.

use crate::client::{decode, execute, json_request, trim_base_url};
use crate::transport::{Method, Transport, UreqTransport};
use crate::{HostedAppDiscovery, Result};

pub const HOSTED_APP_DISCOVERY_PATH: &str = "/.well-known/custd.json";

/// Reads the discovery file of the app at `app_origin`, such as `https://counter.apps.custd.com`.
pub fn read_hosted_app_discovery(app_origin: &str) -> Result<HostedAppDiscovery> {
    read_with(&UreqTransport::new(), app_origin)
}

pub(crate) fn read_with(transport: &dyn Transport, app_origin: &str) -> Result<HostedAppDiscovery> {
    let url = format!(
        "{}{HOSTED_APP_DISCOVERY_PATH}",
        trim_base_url(app_origin.to_owned())
    );
    let request = json_request(Method::Get, url, Vec::new(), None::<&()>)?;
    decode(&execute(transport, &request)?.body)
}
