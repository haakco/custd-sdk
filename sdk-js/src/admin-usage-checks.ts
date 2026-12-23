import type { UsageQuery, UsageReport } from "./admin-usage.js";
import {
  optionalString,
  requireBoolean,
  requireInteger,
  requireObjectList,
  requireRecord,
  requireString,
} from "./response-validation.js";

/** The row cap the service applies when a request omits a limit. */
export const USAGE_DEFAULT_LIMIT = 500;

/** The most rows the usage endpoint returns in one request. */
export const USAGE_MAX_LIMIT = 5000;

// assertUsageReport validates the named response DTO. The service emits every
// required field, so a truncated or wrongly shaped body fails here instead of
// surfacing as a zero-valued report.
export function assertUsageReport(value: unknown): UsageReport {
  const context = "usage response";
  const report = requireRecord(value, context);
  requireString(report, "schemaVersion", context);
  requireString(report, "start", context);
  requireString(report, "end", context);
  requireInteger(report, "sourceWatermark", context);
  requireBoolean(report, "containsProvisional", context);
  requireBoolean(report, "containsIncomplete", context);
  optionalString(report, "companySlug", context);
  for (const [index, row] of requireObjectList(report, "rows", context).entries()) {
    const rowContext = `${context} rows[${index}]`;
    requireString(row, "accountCompanySlug", rowContext);
    requireString(row, "dataSpaceCompanySlug", rowContext);
    requireString(row, "meterSlug", rowContext);
    requireInteger(row, "meterVersion", rowContext);
    requireString(row, "unit", rowContext);
    requireString(row, "windowStart", rowContext);
    requireString(row, "windowEnd", rowContext);
    requireInteger(row, "quantity", rowContext);
    requireInteger(row, "sourceWatermark", rowContext);
    requireString(row, "completenessState", rowContext);
    requireInteger(row, "correctionGeneration", rowContext);
    requireInteger(row, "calculationVersion", rowContext);
  }
  for (const [index, total] of requireObjectList(report, "totals", context).entries()) {
    const totalContext = `${context} totals[${index}]`;
    requireString(total, "accountCompanySlug", totalContext);
    requireString(total, "dataSpaceCompanySlug", totalContext);
    requireString(total, "meterSlug", totalContext);
    requireString(total, "unit", totalContext);
    requireInteger(total, "quantity", totalContext);
  }
  return report as unknown as UsageReport;
}

// RFC3339_PATTERN is the documented usage-window grammar: a full timestamp with
// the T separator, an explicit Z or numeric offset, and captured date and clock
// components. It rejects values Date.parse accepts, such as a date-only string
// or a space-separated timestamp.
const RFC3339_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function parseInstant(value: string, field: string): number {
  const match = RFC3339_PATTERN.exec(value);
  if (match === null) {
    throw new RangeError(`custd: usage ${field} must be an RFC3339 timestamp`);
  }
  // Date.parse normalizes values that are not valid RFC3339 clock times: hour 24
  // rolls to the next day and second 60 rolls to the next minute. Bound the
  // clock components before trusting the parse, exactly as the calendar date is
  // checked below.
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (hour > 23 || minute > 59 || second > 59) {
    throw new RangeError(`custd: usage ${field} must be an RFC3339 timestamp`);
  }
  // Date.parse normalizes an impossible day such as February 30, so verify the
  // calendar date itself before trusting the parsed instant.
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    throw new RangeError(`custd: usage ${field} must be an RFC3339 timestamp`);
  }
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    throw new RangeError(`custd: usage ${field} must be an RFC3339 timestamp`);
  }
  return parsed;
}

/** Refuses a window or limit the service would refuse. */
export function usageQueryParams<T extends Pick<UsageQuery, "start" | "end" | "limit">>(query: T): T {
  const { limit } = query;
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > USAGE_MAX_LIMIT)) {
    throw new RangeError(`custd: usage limit must be between 1 and ${USAGE_MAX_LIMIT}`);
  }
  const start = query.start === undefined ? undefined : parseInstant(query.start, "start");
  const end = query.end === undefined ? undefined : parseInstant(query.end, "end");
  if (start !== undefined && end !== undefined && start >= end) {
    throw new RangeError("custd: usage start must be before end");
  }
  return query;
}
