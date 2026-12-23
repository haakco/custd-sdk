import { withoutWriteKey } from "./admin-sites-checks.js";
/** The old key stays valid for these hours; the service allows at most a week. */
export function assertOverlapHours({ overlapHours }) {
    if (overlapHours !== undefined && (!Number.isInteger(overlapHours) || overlapHours < 0 || overlapHours > 168)) {
        throw new Error("custd: overlapHours must be an integer between 0 and 168");
    }
    return { overlapHours };
}
export { withoutWriteKey } from "./admin-sites-checks.js";
export function withoutSiteWriteKey(answer) {
    return { ...answer, site: withoutWriteKey(answer.site) };
}
