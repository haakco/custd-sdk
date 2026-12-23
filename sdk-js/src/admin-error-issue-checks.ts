import type { MobileErrorKeyRotateRequest, ServerErrorSiteResponse } from "./admin-error-issue-calls.js";
import { withoutWriteKey } from "./admin-sites-checks.js";

/** The old key stays valid for these hours; the service allows at most a week. */
export function assertOverlapHours({ overlapHours }: MobileErrorKeyRotateRequest): MobileErrorKeyRotateRequest {
  if (overlapHours !== undefined && (!Number.isInteger(overlapHours) || overlapHours < 0 || overlapHours > 168)) {
    throw new Error("custd: overlapHours must be an integer between 0 and 168");
  }
  return { overlapHours };
}

export { withoutWriteKey } from "./admin-sites-checks.js";

export function withoutSiteWriteKey(answer: ServerErrorSiteResponse): ServerErrorSiteResponse {
  return { ...answer, site: withoutWriteKey(answer.site) };
}
