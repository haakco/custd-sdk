// A domain's traffic and AI visibility read from its web server access logs,
// and the platform operator's replay of one access-log hour.
// SiteDomainAdminClient sends them. A count Custd did not read is absent, never 0.

/** A 400 on replayAccessLogHour: hourStart must start a finished UTC hour within the last 28 days. */
export const ACCESS_LOG_HOUR_INVALID_CODE = "access_log_hour_invalid";

/** The key that collects the rows beyond each day's top rows. */
export const TRAFFIC_OTHER_KEY = "(other)";
