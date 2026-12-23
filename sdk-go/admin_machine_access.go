package custd

// MachineAccessArea is one feature area a machine access setting controls.
type MachineAccessArea string

const (
	MachineAccessSites           MachineAccessArea = "sites"
	MachineAccessReporting       MachineAccessArea = "reporting"
	MachineAccessPrivacyErasure  MachineAccessArea = "privacy_erasure"
	MachineAccessDestructiveJobs MachineAccessArea = "destructive_jobs"
	MachineAccessUsersAccess     MachineAccessArea = "users_access"
	MachineAccessProvisioning    MachineAccessArea = "provisioning_credentials"
	MachineAccessIngestSchemas   MachineAccessArea = "ingest_schemas"
	MachineAccessUsageBilling    MachineAccessArea = "usage_billing"
)

// One area's setting. A company setting is allowed or blocked; a machine
// override may also inherit, which defers to the company setting.
const (
	MachineAccessAllowed = "allowed"
	MachineAccessBlocked = "blocked"
	MachineAccessInherit = "inherit"
)

// MachineAccessDecidedBy names the setting that decided an area, or that refused a request.
type MachineAccessDecidedBy string

const (
	// MachineAccessDecidedByCompany is the company's default for the area.
	MachineAccessDecidedByCompany MachineAccessDecidedBy = "company"
	// MachineAccessDecidedByMachine is the machine's own override for the area.
	MachineAccessDecidedByMachine MachineAccessDecidedBy = "machine"
	// MachineAccessDecidedByScope means the effective view found no matching OAuth scope.
	MachineAccessDecidedByScope MachineAccessDecidedBy = "scope"
	// MachineAccessDecidedBySupportAutomation is the target company's "Allow Custd support
	// automation" setting, which refuses Custd's platform operator machine acting inside it.
	MachineAccessDecidedBySupportAutomation MachineAccessDecidedBy = "support_automation"
)

const (
	// ProblemCodeMachineAccessBlocked is the problem code of a request a machine access setting
	// refused; Problem.MachineAccess says which.
	ProblemCodeMachineAccessBlocked = "machine_access_blocked"
	// ProblemCodeMachineAccessUnavailable is the problem code when the policy could not be read.
	// It is a bounded retry, not a setting to change.
	ProblemCodeMachineAccessUnavailable = "machine_access_unavailable"
)

// MachineAccessBlock is the machine-readable reason a request was refused.
type MachineAccessBlock struct {
	Area        MachineAccessArea      `json:"area"`
	BlockedBy   MachineAccessDecidedBy `json:"blockedBy"`
	CompanySlug string                 `json:"companySlug"`
	ClientID    string                 `json:"clientId"`
}
