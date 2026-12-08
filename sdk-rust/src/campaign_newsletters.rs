//! Newsletters: one published email sent to a list or a saved segment.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::NO_BODY;
use crate::campaign_email::CampaignTestSelection;
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

/// One published email for a list or a saved segment. Set one of the two audience IDs.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignNewsletterRequest {
    /// Your UUID for the newsletter. Sending the same request again does nothing.
    pub id: String,
    /// Up to seven days ahead. A past time sends now.
    pub scheduled_at: String,
    pub campaign: CampaignTestSelection,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audience_list_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audience_segment_id: Option<String>,
}

/// One newsletter and how its emails are doing.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignNewsletter {
    pub id: String,
    pub scheduled_at: String,
    pub revision: String,
    pub recipients: i64,
    /// Contacts left out because they may not be emailed.
    pub excluded: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cancelled_at: Option<String>,
    pub pending: i64,
    pub processing: i64,
    pub sent: i64,
    pub failed: i64,
    pub cancelled: i64,
}

/// The latest newsletters, newest first.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignNewsletterList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub newsletters: Vec<CampaignNewsletter>,
}

fn newsletters_path(company_slug: &str) -> String {
    format!(
        "/api/v1/campaign-email/newsletters/{}",
        percent_encode(company_slug)
    )
}

impl CustdClient {
    /// List the named company's latest newsletters, newest first.
    pub fn list_campaign_newsletters(&self, company_slug: &str) -> Result<CampaignNewsletterList> {
        self.call(Method::Get, &newsletters_path(company_slug), NO_BODY)
    }

    /// Send a newsletter to the confirmed subscribers of a list or segment.
    pub fn schedule_campaign_newsletter(
        &self,
        company_slug: &str,
        request: &CampaignNewsletterRequest,
    ) -> Result<CampaignNewsletter> {
        self.call(Method::Post, &newsletters_path(company_slug), Some(request))
    }

    /// Stop the emails that have not been handed over yet.
    pub fn cancel_campaign_newsletter(
        &self,
        company_slug: &str,
        newsletter_id: &str,
    ) -> Result<CampaignNewsletter> {
        let path = format!(
            "{}/{}/cancel",
            newsletters_path(company_slug),
            percent_encode(newsletter_id)
        );
        self.call(Method::Post, &path, NO_BODY)
    }
}
