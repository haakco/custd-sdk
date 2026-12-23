package custd

import (
	"context"
	"net/http"
	"strings"
)

// CreatePlanWithIdempotencyKey creates or replays an RLS reconciliation plan.
func (c *RLSAdminClient) CreatePlanWithIdempotencyKey(
	ctx context.Context, req RLSPlanRequest, key string,
) (*RLSPlan, error) {
	return callFor[RLSPlan](ctx, c.admin.client, apiCall{
		surface: adminSurface, method: http.MethodPost, path: "/api/v1/admin/rls/reconciliation-plans",
		headers: map[string]string{idempotencyKeyHeader: strings.TrimSpace(key)}, needsKey: true, body: req,
	})
}
