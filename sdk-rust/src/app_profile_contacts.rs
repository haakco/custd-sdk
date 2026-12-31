//! Self-service email and phone contact points for the signed-in application user.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::api_path::{NO_BODY, path_value};
use crate::client::CustdClient;
use crate::transport::Method;
use crate::wire::null_as_empty;
use crate::{
    AddContactEmailRequest, AddContactPhoneRequest, ContactEmailPoint, ContactPhonePoint, Result,
};

/// Contact kind value identifying an email verification challenge.
pub const CONTACT_POINT_KIND_EMAIL: &str = "email";
/// Contact kind value identifying a phone verification challenge.
pub const CONTACT_POINT_KIND_PHONE: &str = "phone";

const CONTACTS_PATH: &str = "/api/v1/app/profile/contacts";
const CONTACT_EMAILS_PATH: &str = "/api/v1/app/profile/contacts/emails";
const CONTACT_PHONES_PATH: &str = "/api/v1/app/profile/contacts/phones";

/// Email and phone contact points linked to the signed-in application user.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContactPointList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub emails: Vec<ContactEmailPoint>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub phones: Vec<ContactPhonePoint>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_phone_region: Option<String>,
}

/// One-time verification code submission for a linked email or phone contact point.
#[derive(Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfirmContactVerificationRequest {
    pub code: String,
}

impl fmt::Debug for ConfirmContactVerificationRequest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ConfirmContactVerificationRequest")
            .field("code", &"[REDACTED]")
            .finish()
    }
}

/// Active email or phone verification challenge returned when verification starts.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContactVerificationChallengeResponse {
    pub contact_kind: String,
    pub link_id: String,
    pub destination: String,
    pub expires_at: String,
    pub last_sent_at: String,
}

impl CustdClient {
    /// List every email address and phone number linked to the signed-in application user.
    pub fn list_current_app_profile_contacts(&self) -> Result<ContactPointList> {
        self.call(Method::Get, CONTACTS_PATH, NO_BODY)
    }

    /// Link an additional email address to the signed-in application user.
    pub fn add_current_app_profile_email(
        &self,
        request: &AddContactEmailRequest,
    ) -> Result<ContactEmailPoint> {
        self.call(Method::Post, CONTACT_EMAILS_PATH, Some(request))
    }

    /// Remove a linked email address from the signed-in application user.
    pub fn remove_current_app_profile_email(&self, link_id: &str) -> Result<ContactPointList> {
        let path = format!("{CONTACT_EMAILS_PATH}/{}", path_value(link_id)?);
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Promote a linked email address to primary.
    pub fn promote_current_app_profile_email(&self, link_id: &str) -> Result<ContactEmailPoint> {
        let path = format!("{CONTACT_EMAILS_PATH}/{}/primary", path_value(link_id)?);
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Start a verification challenge for a linked email address.
    pub fn start_current_app_profile_email_verification(
        &self,
        link_id: &str,
    ) -> Result<ContactVerificationChallengeResponse> {
        let path = format!("{CONTACT_EMAILS_PATH}/{}/verify", path_value(link_id)?);
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Confirm a linked email address verification challenge with its one-time code.
    pub fn confirm_current_app_profile_email_verification(
        &self,
        link_id: &str,
        request: &ConfirmContactVerificationRequest,
    ) -> Result<ContactEmailPoint> {
        let path = format!(
            "{CONTACT_EMAILS_PATH}/{}/verify/confirm",
            path_value(link_id)?
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Link an additional phone number to the signed-in application user.
    pub fn add_current_app_profile_phone(
        &self,
        request: &AddContactPhoneRequest,
    ) -> Result<ContactPhonePoint> {
        self.call(Method::Post, CONTACT_PHONES_PATH, Some(request))
    }

    /// Remove a linked phone number from the signed-in application user.
    pub fn remove_current_app_profile_phone(&self, link_id: &str) -> Result<ContactPointList> {
        let path = format!("{CONTACT_PHONES_PATH}/{}", path_value(link_id)?);
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Promote a linked phone number to primary.
    pub fn promote_current_app_profile_phone(&self, link_id: &str) -> Result<ContactPhonePoint> {
        let path = format!("{CONTACT_PHONES_PATH}/{}/primary", path_value(link_id)?);
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Start a verification challenge for a linked phone number.
    pub fn start_current_app_profile_phone_verification(
        &self,
        link_id: &str,
    ) -> Result<ContactVerificationChallengeResponse> {
        let path = format!("{CONTACT_PHONES_PATH}/{}/verify", path_value(link_id)?);
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Confirm a linked phone number verification challenge with its one-time code.
    pub fn confirm_current_app_profile_phone_verification(
        &self,
        link_id: &str,
        request: &ConfirmContactVerificationRequest,
    ) -> Result<ContactPhonePoint> {
        let path = format!(
            "{CONTACT_PHONES_PATH}/{}/verify/confirm",
            path_value(link_id)?
        );
        self.call(Method::Post, &path, Some(request))
    }
}
