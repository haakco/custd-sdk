package custd

// Whether an environment is served as a hosted application. An absent mode reads as disabled on the server.
const (
	AuthProjectHostingDisabled = "disabled"
	AuthProjectHostingEnabled  = "enabled"
)

// The capabilities a hosted application turns on. The discovery document lists the enabled ones, so the app wires
// only those.
const (
	AuthProjectHostingTracking     = "tracking"
	AuthProjectHostingErrorCapture = "error_capture"
	AuthProjectHostingAppData      = "app_data"
	AuthProjectHostingSignIn       = "sign_in"
)
