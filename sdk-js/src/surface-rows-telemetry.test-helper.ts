import type { RowArea } from "./surface-conformance.test-helper.js";

const root = "/api/v1/telemetry";
const from = "2026-11-20T06:00:00Z";
const to = "2026-11-20T07:00:00Z";

export const telemetryRows: RowArea = {
  rows: [
    {
      id: `analytics-api POST ${root}/traces/search`,
      call: (c) =>
        c.custd.analytics.searchTelemetryTraces({
          serviceName: "api",
          httpRoute: "/cases",
          minDurationMs: 100,
          errorsOnly: true,
          from,
          to,
          limit: 10,
          cursor: "cursor-1",
        }),
    },
    {
      id: `analytics-api GET ${root}/traces/{traceId}`,
      params: { traceId: "trace-1" },
      call: (c) => c.custd.analytics.getTelemetryTrace("trace-1"),
    },
    {
      id: `analytics-api POST ${root}/logs/search`,
      call: (c) =>
        c.custd.analytics.searchTelemetryLogs({
          serviceName: "api",
          severity: "ERROR",
          traceId: "trace-1",
          route: "/cases",
          contains: "timeout",
          from,
          to,
          limit: 10,
          cursor: "cursor-1",
        }),
    },
    {
      id: `analytics-api POST ${root}/logs/context`,
      call: (c) =>
        c.custd.analytics.getTelemetryLogContext({
          serviceName: "api",
          traceId: "trace-1",
          anchor: from,
          window: 60_000_000_000,
          limit: 10,
        }),
    },
    {
      id: `analytics-api GET ${root}/dependencies`,
      query: { from, to },
      call: (c) => c.custd.analytics.getTelemetryDependencies({ from, to }),
    },
    {
      id: `analytics-api POST ${root}/health/lookup`,
      call: (c) =>
        c.custd.analytics.getTelemetryRuntimeHealth({
          routes: [{ method: "GET", route: "/cases" }],
          serviceName: "api",
          windowHours: 6,
        }),
    },
    {
      id: `analytics-api POST ${root}/incidents`,
      call: (c) =>
        c.custd.analytics.getTelemetryIncidentContext({
          traceId: "trace-1",
          issueUuid: "issue-1",
          siteUuid: "site-1",
          service: "api",
          route: "/cases",
          from,
          to,
        }),
    },
    {
      id: `analytics-api GET ${root}/metrics`,
      query: { search: "cpu", cursor: "cursor-1", limit: "10" },
      call: (c) => c.custd.analytics.listTelemetryMetrics({ search: "cpu", cursor: "cursor-1", limit: 10 }),
    },
    {
      id: `analytics-api GET ${root}/metrics/labels`,
      query: { metric: "system.cpu.time", label: "state", limit: "10" },
      call: (c) =>
        c.custd.analytics.listTelemetryMetricLabels({ metric: "system.cpu.time", label: "state", limit: 10 }),
    },
    {
      id: `analytics-api POST ${root}/metrics/query`,
      call: (c) =>
        c.custd.analytics.queryTelemetryMetric({
          metric: "system.cpu.time",
          aggregate: "rate",
          filters: [{ label: "host.name", value: "web-1" }],
          groupBy: ["state"],
          stepSeconds: 60,
          from,
          to,
        }),
    },
    {
      id: `analytics-api GET ${root}/systems`,
      query: { search: "web", kind: "host", environment: "prod", cursor: "cursor-1", limit: "10" },
      call: (c) =>
        c.custd.analytics.listTelemetrySystems({
          search: "web",
          kind: "host",
          environment: "prod",
          cursor: "cursor-1",
          limit: 10,
        }),
    },
    {
      id: `analytics-api GET ${root}/systems/{systemId}/usage`,
      params: { systemId: "system-1" },
      query: { range: "24h" },
      call: (c) => c.custd.analytics.getTelemetrySystemUsage("system-1", "24h"),
    },
    {
      id: `analytics-api GET ${root}/systems/{systemId}/live`,
      params: { systemId: "system-1" },
      query: { speed: "fastest" },
      call: (c) => c.custd.analytics.getTelemetrySystemLive("system-1", "fastest"),
    },
    {
      id: `analytics-api GET ${root}/system-usage`,
      query: { search: "web", kind: "host", environment: "prod", range: "7d", cursor: "cursor-1", limit: "10" },
      call: (c) =>
        c.custd.analytics.listTelemetrySystemUsage({
          search: "web",
          kind: "host",
          environment: "prod",
          range: "7d",
          cursor: "cursor-1",
          limit: 10,
        }),
    },
    {
      id: `analytics-api GET ${root}/agent-usage`,
      query: { days: "30", harness: "claude-code", model: "m1", repository: "acme/shop" },
      call: (c) =>
        c.custd.analytics.getAgentUsage({ days: 30, harness: "claude-code", model: "m1", repository: "acme/shop" }),
    },
    {
      id: `analytics-api GET ${root}/findings`,
      query: { windowHours: "48", service: "api" },
      call: (c) => c.custd.analytics.listTelemetryFindings({ windowHours: 48, service: "api" }),
    },
    {
      id: `analytics-api GET ${root}/releases/compare`,
      query: { windowHours: "48", release: "v1", repository: "acme/shop" },
      call: (c) =>
        c.custd.analytics.compareTelemetryRelease({ windowHours: 48, release: "v1", repository: "acme/shop" }),
    },
    {
      id: `analytics-api GET ${root}/log-rules`,
      call: (c) => c.custd.analytics.listLogRules(),
    },
    {
      id: `analytics-api POST ${root}/log-rules/preview`,
      query: { windowHours: "48" },
      call: (c) => c.custd.analytics.previewLogRule({ match: { by: "event", value: "job.done" } }, 48),
    },
    {
      id: `analytics-api PUT ${root}/log-rules/{name}`,
      params: { name: "jobs.done" },
      call: (c) => c.custd.analytics.saveLogRule("jobs.done", { match: { by: "event", value: "job.done" } }),
    },
    {
      id: `analytics-api DELETE ${root}/log-rules/{name}`,
      params: { name: "jobs.done" },
      call: (c) => c.custd.analytics.deleteLogRule("jobs.done"),
    },
    {
      id: `analytics-api GET ${root}/saved-queries`,
      call: (c) => c.custd.analytics.listTelemetrySavedQueries(),
    },
    {
      id: `analytics-api POST ${root}/saved-queries`,
      call: (c) =>
        c.custd.analytics.upsertTelemetrySavedQuery({
          queryUuid: "query-1",
          queryName: "Slow cases",
          signalKind: "traces",
          filter: { serviceName: "api" },
        }),
    },
    {
      id: `analytics-api DELETE ${root}/saved-queries/{queryUuid}`,
      params: { queryUuid: "query-1" },
      call: (c) => c.custd.analytics.deleteTelemetrySavedQuery("query-1"),
    },
  ],
  decoded: [],
};
