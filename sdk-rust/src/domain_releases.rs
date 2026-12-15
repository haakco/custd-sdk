//! Staff domain release (Admin API): HaakCo staff see every company's holdings of an exact name and
//! release the ones one company holds, so another company can prove and hold it. Both calls need
//! `platform.domains.release`.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::Method;

const HOLDERS: &str = "/api/v1/admin/domain-holders";
const RELEASES: &str = "/api/v1/admin/domain-releases";

/// A company holds the name as an app's domain.
pub const DOMAIN_HOLDING_SURFACE_APP: &str = "app";
/// A company holds the name as a sign-in domain.
pub const DOMAIN_HOLDING_SURFACE_SIGN_IN: &str = "sign_in";
/// A company holds the name as a reply-email domain.
pub const DOMAIN_HOLDING_SURFACE_REPLY_EMAIL: &str = "reply_email";
/// A company holds the name as a company domain.
pub const DOMAIN_HOLDING_SURFACE_COMPANY_DOMAIN: &str = "company_domain";

/// The holding is in place.
pub const DOMAIN_HOLDING_STATE_HELD: &str = "held";
/// The holding's release has started but not finished.
pub const DOMAIN_HOLDING_STATE_RELEASING: &str = "releasing";
/// The holding is released.
pub const DOMAIN_HOLDING_STATE_RELEASED: &str = "released";

/// The name's DNS still points traffic here.
pub const DOMAIN_HOLDING_IN_USE_DNS_POINTS_HERE: &str = "dns_points_here";
/// The name's mail still routes here.
pub const DOMAIN_HOLDING_IN_USE_MAIL_ROUTES_HERE: &str = "mail_routes_here";
/// People still sign in at the name.
pub const DOMAIN_HOLDING_IN_USE_PEOPLE_SIGN_IN: &str = "people_sign_in";
/// The name's DNS could not be read, so whether it is in use is unknown.
pub const DOMAIN_HOLDING_IN_USE_RESOLVER_UNAVAILABLE: &str = "resolver_unavailable";

/// A 409: the name's DNS still sends traffic, mail or sign-ins here; nothing was released.
pub const DOMAIN_IN_USE_CODE: &str = "domain_in_use";
/// A 503: the name's DNS could not be read; nothing was released.
pub const DOMAIN_ROUTE_UNKNOWN_CODE: &str = "domain_route_unknown";
/// A 404: the company holds no part of the name.
pub const DOMAIN_NOT_HELD_CODE: &str = "domain_not_held";
/// A 400: a release needs a reason.
pub const DOMAIN_RELEASE_REASON_REQUIRED_CODE: &str = "domain_release_reason_required";
/// A 503: a surface could not say who holds the name; retry.
pub const DOMAIN_HOLDERS_UNAVAILABLE_CODE: &str = "domain_holders_unavailable";
/// A 503: a surface could not release its holding; retry to finish the release.
pub const DOMAIN_RELEASE_UNAVAILABLE_CODE: &str = "domain_release_unavailable";

/// One company's hold of a name on one surface. `surface` is a `DOMAIN_HOLDING_SURFACE_*`
/// value, `state` a `DOMAIN_HOLDING_STATE_*` value and `in_use` a `DOMAIN_HOLDING_IN_USE_*` value.
/// `reference` is the surface's own id for it; `stops` says what stops working for the holder and
/// `permanent` what cannot be undone, if anything. `in_use` and `in_use_detail` say why it cannot
/// be released now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DomainHolding {
    pub company_slug: String,
    pub company_name: String,
    pub surface: String,
    pub reference: String,
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub in_use: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub in_use_detail: Option<String>,
    pub stops: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub permanent: Option<String>,
}

/// Every company's holdings of one exact name.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DomainHolderList {
    pub name: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub holders: Vec<DomainHolding>,
}

/// Releases every holding `company_slug` has of the exact `name`; names under it are not released.
/// `reason` (1 to 512 characters) is shown to the holder in its activity.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DomainReleaseRequest {
    pub name: String,
    pub company_slug: String,
    pub reason: String,
}

/// The company's holdings of the name after the release.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DomainRelease {
    pub name: String,
    pub company_slug: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub holdings: Vec<DomainHolding>,
}

impl CustdClient {
    /// List every company's holdings of the exact name. It changes nothing, so it is the dry run of
    /// a release.
    pub fn list_domain_holders(&self, name: &str) -> Result<DomainHolderList> {
        let path = api_path(HOLDERS.to_owned(), &[("name", Some(name.to_owned()))], None);
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Release every holding the company has of the name. [`DOMAIN_IN_USE_CODE`] and
    /// [`DOMAIN_ROUTE_UNKNOWN_CODE`] release nothing; repeating a release finishes one left part
    /// done.
    pub fn release_domain(&self, request: &DomainReleaseRequest) -> Result<DomainRelease> {
        self.call(Method::Post, RELEASES, Some(request))
    }
}
