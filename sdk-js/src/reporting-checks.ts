import type { SubjectInsightRequest, SubjectInsightResponse } from "./reporting.js";
import type { RenderedWidgetData } from "./shared-types.js";

const forbiddenReportingTrustKeys = new Set([
  "rawpayload",
  "sql",
  "token",
  "secret",
  "stack",
  "email",
  "ipaddress",
  "hostname",
  "orderid",
  "carttoken",
]);

export function assertSubjectInsightRequest(sent: SubjectInsightRequest): SubjectInsightRequest {
  if (!isValidSubjectInsightRequest(sent)) throw new Error("custd: invalid subject insight request");
  return sent;
}

export function assertSubjectInsightResponse(answer: SubjectInsightResponse): SubjectInsightResponse {
  assertRenderedData(answer?.data, "custd: invalid subject insight response");
  return answer;
}

/** Refuses an answer that is not the documented one, or whose trust block carries raw or personal data. */
export function assertRenderedWidgetData(data: RenderedWidgetData): RenderedWidgetData {
  return assertRenderedData(data, "custd: invalid reporting response");
}

function assertRenderedData(data: RenderedWidgetData, refusal: string): RenderedWidgetData {
  if (!isRenderedWidgetData(data)) throw new Error(refusal);
  if (containsForbiddenReportingTrustKey(data.trust)) throw new Error("custd: unsafe reporting trust diagnostics");
  return data;
}

function isValidSubjectInsightRequest(request: SubjectInsightRequest): boolean {
  const allowedKeys = new Set(["template", "subject", "from", "to", "rangeDays"]);
  if (
    !request ||
    !isRecord(request) ||
    Object.keys(request).some((key) => !allowedKeys.has(key)) ||
    typeof request.template !== "string" ||
    !/^[a-z][a-z0-9_]{0,127}$/.test(request.template) ||
    typeof request.subject !== "string" ||
    request.subject.trim() === "" ||
    request.subject.length > 512
  ) {
    return false;
  }
  const hasRangeDays = request.rangeDays !== undefined;
  const hasFrom = request.from !== undefined;
  const hasTo = request.to !== undefined;
  if (hasRangeDays === (hasFrom || hasTo)) return false;
  if (request.rangeDays !== undefined) {
    return Number.isInteger(request.rangeDays) && request.rangeDays >= 1 && request.rangeDays <= 366;
  }
  if (typeof request.from !== "string" || typeof request.to !== "string") return false;
  if (!isValidRfc3339(request.from) || !isValidRfc3339(request.to)) return false;
  const from = Date.parse(request.from);
  const to = Date.parse(request.to);
  return Number.isFinite(from) && Number.isFinite(to) && to > from && to - from <= 366 * 24 * 60 * 60 * 1000;
}

function isValidRfc3339(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const offsetHour = offsetHourText === undefined ? 0 : Number(offsetHourText);
  const offsetMinute = offsetMinuteText === undefined ? 0 : Number(offsetMinuteText);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  return (
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59 &&
    offsetHour <= 24 &&
    offsetMinute <= 59 &&
    (offsetHour !== 24 || offsetMinute === 0)
  );
}

function isRenderedWidgetData(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.buckets) &&
    value.buckets.every(isRenderedWidgetBucket) &&
    isRenderedMetricValue(value.value) &&
    isInteger(value.queryDurationMs) &&
    isOptionalInteger(value.parquetUriCount) &&
    isInteger(value.snapshotAgeMs) &&
    isInteger(value.eventLagP95Ms) &&
    (value.metadata === undefined || isReportingQueryMetadata(value.metadata)) &&
    (value.sources === undefined || (Array.isArray(value.sources) && value.sources.every(isReportingSourceSummary))) &&
    isOptionalStringArray(value.warnings) &&
    (value.delta === undefined || isRenderedMetricValue(value.delta)) &&
    isOptionalFiniteNumber(value.deltaPercent) &&
    isOptionalString(value.deltaLabel) &&
    isOptionalString(value.secondaryLabel) &&
    (value.trust === undefined || isRenderedReportingTrust(value.trust))
  );
}

function isRenderedWidgetBucket(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.date === "string" &&
    isRenderedMetricValue(value.value) &&
    typeof value.source === "string" &&
    isInteger(value.queryDurationMs) &&
    isOptionalInteger(value.parquetUriCount) &&
    isOptionalString(value.message) &&
    (value.secondary === undefined || isRenderedMetricValue(value.secondary))
  );
}

function isRenderedMetricValue(value: unknown): boolean {
  return (
    isRecord(value) &&
    isFiniteNumber(value.value) &&
    typeof value.unit === "string" &&
    isInteger(value.sampleCount) &&
    typeof value.dataSufficiency === "string" &&
    typeof value.complete === "boolean" &&
    (value.truncated === undefined || typeof value.truncated === "boolean")
  );
}

function isReportingQueryMetadata(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.resolvedTemplate === "string" &&
    isOptionalString(value.rangeStart) &&
    isOptionalString(value.rangeEnd) &&
    isInteger(value.effectiveMaxRows) &&
    isInteger(value.returnedRows) &&
    isInteger(value.returnedBuckets) &&
    isInteger(value.coveredWindows)
  );
}

function isReportingSourceSummary(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.kind === "string" &&
    isInteger(value.count) &&
    isOptionalString(value.coverageStart) &&
    isOptionalString(value.coverageEnd) &&
    typeof value.completeness === "string"
  );
}

function isRenderedReportingTrust(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.status === "string" &&
    typeof value.dataFreshness === "string" &&
    typeof value.retryability === "string" &&
    isReportingNextActionHint(value.nextAction) &&
    isOptionalString(value.lastExport) &&
    isOptionalString(value.schemaVersion) &&
    isOptionalString(value.contractVersion) &&
    typeof value.rollupState === "string" &&
    isOptionalStringArray(value.queryWarnings) &&
    typeof value.coverage === "string" &&
    isOptionalString(value.permissionClass) &&
    typeof value.captureState === "string" &&
    typeof value.consentState === "string" &&
    typeof value.exportState === "string" &&
    isOptionalString(value.partialReason) &&
    isOptionalString(value.unavailableReason)
  );
}

function isReportingNextActionHint(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.action === "string" &&
    isOptionalInteger(value.pollAfterSeconds) &&
    isOptionalInteger(value.maxRetries)
  );
}

function isFiniteNumber(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value);
}

function isInteger(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value);
}

function isOptionalFiniteNumber(value: unknown): boolean {
  return value === undefined || isFiniteNumber(value);
}

function isOptionalInteger(value: unknown): boolean {
  return value === undefined || isInteger(value);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === "string";
}

function isOptionalStringArray(value: unknown): boolean {
  return value === undefined || (Array.isArray(value) && value.every((item) => typeof item === "string"));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function containsForbiddenReportingTrustKey(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(containsForbiddenReportingTrustKey);
  }
  if (!value || typeof value !== "object") {
    return false;
  }
  return Object.entries(value).some(
    ([key, child]) => forbiddenReportingTrustKeys.has(key.toLowerCase()) || containsForbiddenReportingTrustKey(child),
  );
}
