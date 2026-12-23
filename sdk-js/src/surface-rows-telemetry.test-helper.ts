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
      id: `analytics-api GET ${root}/health`,
      query: { service: "api", route: "/cases", windowHours: "6" },
      call: (c) => c.custd.analytics.getTelemetryRuntimeHealth({ service: "api", route: "/cases", windowHours: 6 }),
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
