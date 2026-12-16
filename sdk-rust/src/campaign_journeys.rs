//! Campaign email journeys, and the contact events that drive them.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::NO_BODY;
use crate::campaign_email::{CampaignTestSelection, contacts_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

/// What starts a contact on a journey.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CampaignJourneyEntryKind {
    Signup,
    Event,
    Segment,
    Score,
}

/// Which contacts start a journey.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignJourneyEntry {
    pub kind: CampaignJourneyEntryKind,
    /// `None` for the default subscription or a segment.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audience_list_id: Option<String>,
    /// Set for [`CampaignJourneyEntryKind::Event`].
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub event: Option<String>,
    /// Set for [`CampaignJourneyEntryKind::Segment`].
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub segment_id: Option<String>,
    /// Minimum lead score that starts the journey, when kind is [`CampaignJourneyEntryKind::Score`].
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_score: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CampaignJourneyStepKind {
    Send,
    Wait,
    Condition,
    Exit,
    NotifySlack,
    NotifyWebhook,
    SyncCrm,
}

/// One step of a journey. Steps run in order.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignJourneyStep {
    pub id: String,
    pub kind: CampaignJourneyStepKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email: Option<CampaignTestSelection>,
    /// A second version to compare. Half the contacts get it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email_b: Option<CampaignTestSelection>,
    /// Hours from when the email before it was sent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wait_hours: Option<i64>,
    /// Meets a condition when the contact has had this event since starting the journey.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub segment_id: Option<String>,
    /// Meets a condition when the contact's lead score is at least this value.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_score: Option<i64>,
    /// The later step to go to when a condition is not met. `None` ends the journey.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub otherwise: Option<String>,
    /// Title posted to Slack by a [`CampaignJourneyStepKind::NotifySlack`] step.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message_title: Option<String>,
    /// Body posted to Slack by a [`CampaignJourneyStepKind::NotifySlack`] step.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message_body: Option<String>,
    /// Event name delivered to signed webhooks by a [`CampaignJourneyStepKind::NotifyWebhook`] step.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub webhook_event: Option<String>,
    /// CRM connector UUID targeted by a [`CampaignJourneyStepKind::SyncCrm`] step.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub connector_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignJourneyDefinition {
    pub entry: CampaignJourneyEntry,
    /// The event that ends the journey as a success.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub goal: Option<String>,
    #[serde(deserialize_with = "null_as_empty")]
    pub steps: Vec<CampaignJourneyStep>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignJourneyDraft {
    pub name: String,
    pub definition: CampaignJourneyDefinition,
}

/// A journey's contact counts. `completed` excludes those who reached the goal.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignJourneyContacts {
    pub active: i64,
    pub completed: i64,
    pub goal: i64,
    pub withdrawn: i64,
    pub failed: i64,
}

/// One email version's results, `a` or `b`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignJourneyEmail {
    pub step_id: String,
    pub version: String,
    pub sent: i64,
    pub goals: i64,
    /// Add this to the email's links so Site Insights counts the visits.
    pub link_query: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignJourney {
    pub uuid: String,
    pub name: String,
    pub version: i64,
    /// False before the first start and while paused.
    pub running: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<String>,
    pub definition: CampaignJourneyDefinition,
    pub contacts: CampaignJourneyContacts,
    #[serde(deserialize_with = "null_as_empty")]
    pub emails: Vec<CampaignJourneyEmail>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignJourneyList {
    #[serde(deserialize_with = "null_as_empty")]
    pub journeys: Vec<CampaignJourney>,
}

/// Starts or resumes a journey when true and pauses it when false.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignJourneyRunRequest {
    pub running: bool,
}

/// Something a contact did in your application. `id` is your UUID for it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignContactEvent {
    pub id: String,
    pub email: String,
    pub name: String,
    pub occurred_at: String,
}

/// `recorded` is false when the event ID was already reported.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignContactEventReceipt {
    pub recorded: bool,
}

fn journeys_path(company_slug: &str) -> String {
    format!(
        "/api/v1/campaign-email/journeys/{}",
        percent_encode(company_slug)
    )
}

impl CustdClient {
    /// List the named company's email journeys and their results.
    pub fn list_campaign_journeys(&self, company_slug: &str) -> Result<CampaignJourneyList> {
        self.call(Method::Get, &journeys_path(company_slug), NO_BODY)
    }

    /// Add an email journey. It stays stopped until [`CustdClient::run_campaign_journey`] starts it.
    pub fn create_campaign_journey(
        &self,
        company_slug: &str,
        request: &CampaignJourneyDraft,
    ) -> Result<CampaignJourney> {
        self.call(Method::Post, &journeys_path(company_slug), Some(request))
    }

    /// Give an email journey a new version.
    pub fn save_campaign_journey(
        &self,
        company_slug: &str,
        journey_id: &str,
        request: &CampaignJourneyDraft,
    ) -> Result<CampaignJourney> {
        let path = format!(
            "{}/{}",
            journeys_path(company_slug),
            percent_encode(journey_id)
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Start, resume or pause an email journey.
    pub fn run_campaign_journey(
        &self,
        company_slug: &str,
        journey_id: &str,
        request: &CampaignJourneyRunRequest,
    ) -> Result<CampaignJourney> {
        let path = format!(
            "{}/{}/running",
            journeys_path(company_slug),
            percent_encode(journey_id)
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Report what a contact did in your application. A client using a machine credential with
    /// `events.write` can call it, and repeating an event ID is safe.
    pub fn record_campaign_contact_event(
        &self,
        company_slug: &str,
        request: &CampaignContactEvent,
    ) -> Result<CampaignContactEventReceipt> {
        let path = format!("{}/events", contacts_path(company_slug));
        self.call(Method::Post, &path, Some(request))
    }
}
