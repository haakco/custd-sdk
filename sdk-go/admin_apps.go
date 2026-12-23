package custd

// An app is a hosted application served at <slug>.<apps domain>: an auth
// project whose production environment is hosted. It is addressed by its slug,
// which comes from its name. An app the caller cannot see answers
// app_not_found, exactly like one that does not exist. Releases are deployed
// through the environment's release routes (ListAppReleases and friends).

// Why an app needs attention.
const (
	AppReasonSiteRegistrationIncomplete = "site_registration_incomplete"
	AppReasonSignInNotReady             = "sign_in_not_ready"
)

// Whether a created app's traffic reports are published.
const (
	AppTrafficReportingReady       = "ready"
	AppTrafficReportingUnavailable = "unavailable"
)
