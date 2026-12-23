package custd

import (
	"context"
	"net/http"
	"net/url"
	"time"
)

// AdminSiteTrafficCoverageState is how many of a day's access-log hours were read.
type AdminSiteTrafficCoverageState string

// The values of AdminSiteTrafficDay.Coverage: how many of the day's access-log hours were read.
const (
	AdminSiteTrafficCoverageComplete AdminSiteTrafficCoverageState = "complete"
	AdminSiteTrafficCoveragePartial  AdminSiteTrafficCoverageState = "partial"
	AdminSiteTrafficCoverageMissing  AdminSiteTrafficCoverageState = "missing"
)

// AdminSiteReferrerClass is the class of a traffic referrer.
type AdminSiteReferrerClass string

// The referrer classes of AdminSiteTrafficReferrerClass.Class and AdminSiteTrafficReferrer.Class.
const (
	AdminSiteReferrerClassSearch AdminSiteReferrerClass = "search"
	AdminSiteReferrerClassAI     AdminSiteReferrerClass = "ai"
	AdminSiteReferrerClassSocial AdminSiteReferrerClass = "social"
	AdminSiteReferrerClassOther  AdminSiteReferrerClass = "other"
)

// AdminSiteTrafficOtherKey is the key or path that sums the rows beyond a list's bound.
const AdminSiteTrafficOtherKey = "(other)"

// AccessLogHourInvalidCode is the problem code a 400 carries unless hourStart is the start of a
// finished UTC hour within the last 28 days.
const AccessLogHourInvalidCode = "access_log_hour_invalid"

// AdminSiteTrafficTotals are a range's totals; P50Ms, P95Ms, and P99Ms are nil when no request was timed.
type AdminSiteTrafficTotals struct {
	Requests int64  `json:"requests"`
	Bytes    int64  `json:"bytes"`
	NotFound int64  `json:"notFound"`
	P50Ms    *int64 `json:"p50Ms,omitempty"`
	P95Ms    *int64 `json:"p95Ms,omitempty"`
	P99Ms    *int64 `json:"p99Ms,omitempty"`
}

// AdminSiteTrafficDay is one UTC day (YYYY-MM-DD). Requests, Bytes and NotFound are nil when no
// hour of the day was read.
type AdminSiteTrafficDay struct {
	Date         string                        `json:"date"`
	Coverage     AdminSiteTrafficCoverageState `json:"coverage"`
	HoursRead    int                           `json:"hoursRead"`
	HoursPartial int                           `json:"hoursPartial"`
	HoursFailed  int                           `json:"hoursFailed"`
	HoursMissing int                           `json:"hoursMissing"`
	Requests     *int64                        `json:"requests,omitempty"`
	Bytes        *int64                        `json:"bytes,omitempty"`
	NotFound     *int64                        `json:"notFound,omitempty"`
}

// AdminSiteTrafficSlowPathDay is one UTC day of response times for one slow path.
type AdminSiteTrafficSlowPathDay struct {
	Date       string `json:"date"`
	Requests   int64  `json:"requests"`
	ErrorCount int64  `json:"errorCount,omitempty"`
	P50Ms      int64  `json:"p50Ms"`
	P95Ms      int64  `json:"p95Ms"`
	P99Ms      int64  `json:"p99Ms"`
	MaxMs      int64  `json:"maxMs"`
}

// AdminSiteTrafficSlowPath is one slow path's request count and timings.
type AdminSiteTrafficSlowPath struct {
	Method     string                        `json:"method,omitempty"`
	Path       string                        `json:"path"`
	Requests   int64                         `json:"requests"`
	ErrorCount int64                         `json:"errorCount,omitempty"`
	P50Ms      *int64                        `json:"p50Ms,omitempty"`
	P95Ms      int64                         `json:"p95Ms"`
	P99Ms      *int64                        `json:"p99Ms,omitempty"`
	MaxMs      int64                         `json:"maxMs"`
	PeakAt     string                        `json:"peakAt,omitempty"`
	PeakP95Ms  *int64                        `json:"peakP95Ms,omitempty"`
	Days       []AdminSiteTrafficSlowPathDay `json:"days,omitempty"`
}

// AdminSiteTrafficReferrerClass is one referrer class's request count.
type AdminSiteTrafficReferrerClass struct {
	Class    AdminSiteReferrerClass `json:"class"`
	Requests int64                  `json:"requests"`
}

// AdminSiteTrafficReferrer is one referring domain's request count.
type AdminSiteTrafficReferrer struct {
	Class    AdminSiteReferrerClass `json:"class"`
	Domain   string                 `json:"domain"`
	Requests int64                  `json:"requests"`
}

// AdminSiteTraffic is a domain's access-log traffic over From..To (YYYY-MM-DD UTC). Totals is nil
// when no hour was read.
type AdminSiteTraffic struct {
	DomainUUID      string                          `json:"domainUuid"`
	From            string                          `json:"from"`
	To              string                          `json:"to"`
	GeneratedAt     time.Time                       `json:"generatedAt"`
	Coverage        AdminSiteTrafficCoverage        `json:"coverage"`
	Totals          *AdminSiteTrafficTotals         `json:"totals,omitempty"`
	Days            []AdminSiteTrafficDay           `json:"days"`
	StatusClasses   []AdminSiteTrafficCount         `json:"statusClasses"`
	NotFoundPaths   []AdminSiteTrafficCount         `json:"notFoundPaths"`
	SlowPaths       []AdminSiteTrafficSlowPath      `json:"slowPaths"`
	Countries       []AdminSiteTrafficCount         `json:"countries"`
	ReferrerClasses []AdminSiteTrafficReferrerClass `json:"referrerClasses"`
	Referrers       []AdminSiteTrafficReferrer      `json:"referrers"`
	Crawlers        []AdminSiteTrafficCrawler       `json:"crawlers"`
}

// GetTraffic returns the domain's access-log traffic from..to (YYYY-MM-DD UTC days); empty days
// use the server's default range.
func (c *SiteDomainAdminClient) GetTraffic(ctx context.Context, domainUUID, from, to string) (*AdminSiteTraffic, error) {
	return callFor[AdminSiteTraffic](ctx, c.admin.client, apiCall{
		surface: adminSurface, method: http.MethodGet, path: "/api/v1/site-domains/{domainUuid}/traffic",
		values: []string{domainUUID}, query: url.Values{"from": queryText(from), "to": queryText(to)},
	})
}
