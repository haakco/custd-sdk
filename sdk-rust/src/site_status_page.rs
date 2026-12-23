//! The link to a Site's public status page.

use crate::SiteStatusPublication;

impl SiteStatusPublication {
    /// The customer link: `<panel origin>/status-page#<publicKey>`.
    pub fn public_url(&self, panel_origin: &str) -> String {
        format!(
            "{}/status-page#{}",
            panel_origin.trim_end_matches('/'),
            self.public_key
        )
    }
}
