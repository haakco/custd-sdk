//! Problem codes of the sign-in domain calls. Branch on [`crate::ApiError::code`], not on the detail text.

/// The company holds as many login addresses as it may; [`crate::ApiError::used`] and
/// [`crate::ApiError::limit`] hold the counts. Final until an address is released or the limit is
/// raised.
pub const AUTH_DOMAIN_LIMIT_REACHED_CODE: &str = "auth_domain_limit_reached";
/// A name, or the company's names together, was removed and set up again too often this week.
/// [`crate::ApiError::retry_at`] says when it is possible again.
pub const AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE: &str = "auth_domain_set_up_too_often";
/// An environment still has a login address, so it and its project cannot be deleted. Remove the
/// address first.
pub const LOGIN_ADDRESS_HELD_CODE: &str = "login_address_held";
/// An operator hold. Admission never clears it.
pub const AUTH_DOMAIN_PAUSED_CODE: &str = "auth_domain_paused";
/// The realm is being retired, so it accepts no further change.
pub const AUTH_DOMAIN_RETIRING_CODE: &str = "auth_domain_retiring";
/// The address was removed. Bind or mint one to turn sign-in on again.
pub const AUTH_DOMAIN_RETIRED_CODE: &str = "auth_domain_retired";
/// The stored claim names a realm slot this deployment no longer installs; it is not moved.
pub const AUTH_DOMAIN_SLOT_UNINSTALLED_CODE: &str = "auth_domain_slot_uninstalled";
/// The environment holds no address.
pub const AUTH_DOMAIN_NOT_BOUND_CODE: &str = "auth_domain_not_bound";
/// The address conflicts with another binding, or the stored claim disagrees with it.
pub const AUTH_DOMAIN_CONFLICT_CODE: &str = "auth_domain_conflict";
/// Reconciliation is already running; read the domain again once it finishes.
pub const AUTH_DOMAIN_BUSY_CODE: &str = "auth_domain_busy";
/// No proven company domain covers the host; the problem names the one to prove first.
pub const AUTH_DOMAIN_UNVERIFIED_CODE: &str = "auth_domain_unverified";
/// This deployment cannot provision sign-in domains at all.
pub const AUTH_DOMAIN_UNAVAILABLE_CODE: &str = "auth_domain_unavailable";
/// The realm already holds an incident image override; clear it first.
pub const AUTH_DOMAIN_IMAGE_OVERRIDE_ACTIVE_CODE: &str = "auth_domain_image_override_active";
/// The realm must serve a forward release before another image override.
pub const AUTH_DOMAIN_IMAGE_OVERRIDE_SPENT_CODE: &str = "auth_domain_image_override_spent";
/// The realm holds no image override to clear.
pub const AUTH_DOMAIN_IMAGE_OVERRIDE_NOT_FOUND_CODE: &str = "auth_domain_image_override_not_found";
/// An override that does not name one component, one exact image and an expiry within 24 hours.
pub const AUTH_DOMAIN_IMAGE_OVERRIDE_INVALID_CODE: &str = "auth_domain_image_override_invalid";
