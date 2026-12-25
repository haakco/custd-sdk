//! Campaign contacts as CSV: an import whose refusal lists the refused rows, and an export page. Also the export of
//! archived messages.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::api_path::path_value;
use crate::client::{CustdClient, checked, decode};
use crate::transport::{HttpResponse, Method};
use crate::uploads::content_type_of;
use crate::wire::null_as_empty;
use crate::{Error, Result};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignContactCsvRefusal {
    pub row: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub field: Option<String>,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignContactCsvImport {
    pub imported: u32,
    #[serde(deserialize_with = "null_as_empty")]
    pub refusals: Vec<CampaignContactCsvRefusal>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CampaignContactCsvExport {
    pub content: Vec<u8>,
    pub next_after: Option<String>,
}

/// Archived campaign messages as JSON lines, one message on each, and their media type.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CampaignMessageArchiveExport {
    pub content_type: String,
    pub bytes: Vec<u8>,
}

impl CampaignMessageArchiveExport {
    pub(crate) fn read(response: HttpResponse) -> Result<Self> {
        Ok(Self {
            content_type: content_type_of(&response),
            bytes: response.body,
        })
    }
}

/// A refused CSV batch retains row details and the server's support identifier.
#[derive(Debug)]
pub enum CampaignContactCsvImportError {
    Refused {
        result: CampaignContactCsvImport,
        request_id: Option<String>,
    },
    Request(Error),
}

impl From<Error> for CampaignContactCsvImportError {
    fn from(error: Error) -> Self {
        Self::Request(error)
    }
}

impl fmt::Display for CampaignContactCsvImportError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Refused { .. } => {
                write!(f, "custd: campaign contact CSV import refused (HTTP 422)")
            }
            Self::Request(error) => write!(f, "{error}"),
        }
    }
}

impl std::error::Error for CampaignContactCsvImportError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Refused { .. } => None,
            Self::Request(error) => Some(error),
        }
    }
}

impl CampaignContactCsvExport {
    pub(crate) fn read(response: HttpResponse) -> Result<Self> {
        Ok(Self {
            next_after: response.header("x-custd-next-cursor").map(str::to_owned),
            content: response.body,
        })
    }
}

impl CustdClient {
    /// Atomically import contact fields without changing campaign consent.
    pub fn import_campaign_contacts_csv(
        &self,
        company_slug: &str,
        content: Vec<u8>,
    ) -> std::result::Result<CampaignContactCsvImport, CampaignContactCsvImportError> {
        let path = format!(
            "/api/v1/campaign-email/contacts/{}/import",
            path_value(company_slug)?
        );
        let response =
            self.exchange_bytes(Method::Post, &path, &[], Some(("text/csv", content)))?;
        if response.status == 422
            && let Ok(result) = decode::<CampaignContactCsvImport>(&response.body)
        {
            let request_id = match checked(response) {
                Err(Error::Api(error)) => error.request_id,
                _ => None,
            };
            return Err(CampaignContactCsvImportError::Refused { result, request_id });
        }
        Ok(decode(&checked(response)?.body)?)
    }
}
