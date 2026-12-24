//! Why deleting an environment, a project or a linked site is refused. A deletion preview names the
//! same codes in `refusal`.

/// An environment still has a login address, so it and its project cannot be deleted. Remove the
/// address first.
pub const LOGIN_ADDRESS_HELD_CODE: &str = "login_address_held";
/// A named site is not one the client linked to what is being deleted. Read the deletion preview
/// again.
pub const LINKED_SITE_CHANGED_CODE: &str = "linked_site_changed";
/// Cleanup of an owned provider client is still observed for the environment. Offboard the
/// environment to finish it.
pub const ENVIRONMENT_HOLDS_DIRECTORY_STORE_CODE: &str = "environment_holds_directory_store";
/// Cleanup of an owned provider client is still observed for one of the project's environments.
/// Offboard that environment to finish it.
pub const PROJECT_HOLDS_DIRECTORY_STORE_CODE: &str = "project_holds_directory_store";
