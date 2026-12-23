import type { MobileErrorKeyRotateRequest, ServerErrorSiteResponse } from "./admin-error-issue-calls.js";
/** The old key stays valid for these hours; the service allows at most a week. */
export declare function assertOverlapHours({ overlapHours }: MobileErrorKeyRotateRequest): MobileErrorKeyRotateRequest;
export { withoutWriteKey } from "./admin-sites-checks.js";
export declare function withoutSiteWriteKey(answer: ServerErrorSiteResponse): ServerErrorSiteResponse;
