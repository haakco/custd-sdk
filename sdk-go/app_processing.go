package custd

import "context"

// Which extraction tiers a job may use.
const (
	AppProcessingModeDeterministic = "deterministic"
	AppProcessingModeAuto          = "auto"
	AppProcessingModeVision        = "vision"
)

// ListAppProcessingJobs lists recent processing jobs for one organisation.
func (c *AuthProjectAdminClient) ListAppProcessingJobs(
	ctx context.Context, slug, organisationID string,
) (*AppProcessingJobList, error) {
	return c.ListAppProcessingJobsPage(ctx, slug, AppProcessingListJobsOptions{OrganisationID: organisationID})
}
