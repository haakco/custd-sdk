//! Values and problem codes of staff domain releases.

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
