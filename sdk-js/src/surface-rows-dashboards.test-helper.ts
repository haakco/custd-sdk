import type { RowArea } from "./surface-conformance.test-helper.js";

const panelInput = {
  title: "Request rate",
  panelKind: "timeseries" as const,
  querySource: "metric" as const,
  queryConfig: {
    metric: "http.server.requests",
    aggregate: "rate",
    serviceName: "api",
    filters: [{ label: "http.route", prefixes: ["/api/"] }],
  },
  displayConfig: { unit: "req/s" },
};

const dashboardVariable = {
  name: "service",
  label: "Service",
  default: "api",
  options: ["api", "worker"],
};

const createDashboardRequest = {
  title: "API Overview",
  slug: "api-overview",
  description: "Core request latency and error rate",
  folder: "ops",
  defaultRange: "6h",
  refreshSeconds: 30,
  tags: ["prod"],
  visibility: "company" as const,
  variables: [dashboardVariable],
  panels: [panelInput],
};

const panelQueryRequest = {
  from: "2026-11-20T06:00:00Z",
  to: "2026-11-21T06:00:00Z",
  range: "6h",
  variables: { service: "api" },
};

export const dashboardsRows: RowArea = {
  rows: [
    {
      id: "dashboards-api GET /api/v1/dashboards",
      params: {},
      query: { folder: "ops", tag: "prod", search: "overview", includeBuiltins: "true" },
      call: (c) =>
        c.custd.dashboards.listDashboards({
          folder: "ops",
          tag: "prod",
          search: "overview",
          includeBuiltins: true,
        }),
    },
    {
      id: "dashboards-api POST /api/v1/dashboards",
      params: {},
      call: (c) => c.custd.dashboards.createDashboard(createDashboardRequest),
    },
    {
      id: "dashboards-api POST /api/v1/dashboards/query-preview",
      params: {},
      call: (c) =>
        c.custd.dashboards.previewDashboardQuery({
          panelKind: "timeseries",
          querySource: "metric",
          queryConfig: panelInput.queryConfig,
          from: "2026-11-20T06:00:00Z",
          to: "2026-11-21T06:00:00Z",
          range: "6h",
          variables: { service: "api" },
        }),
    },
    {
      id: "dashboards-api GET /api/v1/dashboards/{uuid}",
      params: { uuid: "dash-1" },
      call: (c) => c.custd.dashboards.getDashboard("dash-1"),
    },
    {
      id: "dashboards-api PATCH /api/v1/dashboards/{uuid}",
      params: { uuid: "dash-1" },
      call: (c) =>
        c.custd.dashboards.updateDashboard("dash-1", {
          version: 1,
          title: "API Overview v2",
          slug: "api-overview",
          description: "Updated",
          folder: "ops",
          defaultRange: "12h",
          refreshSeconds: 30,
          tags: ["prod"],
          visibility: "company",
          variables: [dashboardVariable],
          panels: [panelInput],
        }),
    },
    {
      id: "dashboards-api DELETE /api/v1/dashboards/{uuid}",
      params: { uuid: "dash-1" },
      response: () => new Response(null, { status: 204 }),
      call: (c) => c.custd.dashboards.deleteDashboard("dash-1"),
    },
    {
      id: "dashboards-api POST /api/v1/dashboards/{uuid}/clone",
      params: { uuid: "dash-1" },
      call: (c) =>
        c.custd.dashboards.cloneDashboard("dash-1", {
          title: "API Overview Copy",
          slug: "api-overview-copy",
          folder: "ops",
          visibility: "private",
        }),
    },
    {
      id: "dashboards-api POST /api/v1/dashboards/{uuid}/panels/{panelUuid}/query",
      params: { uuid: "dash-1", panelUuid: "panel-1" },
      call: (c) => c.custd.dashboards.queryDashboardPanel("dash-1", "panel-1", panelQueryRequest),
    },
    {
      id: "dashboards-api GET /api/v1/dashboards/{uuid}/shares",
      params: { uuid: "dash-1" },
      call: (c) => c.custd.dashboards.listDashboardShares("dash-1"),
    },
    {
      id: "dashboards-api POST /api/v1/dashboards/{uuid}/shares",
      params: { uuid: "dash-1" },
      call: (c) =>
        c.custd.dashboards.createDashboardShare("dash-1", {
          label: "Client status view",
          allowRangeChange: true,
          expiresAt: "2026-11-21T06:00:00Z",
          lockedRange: "24h",
          lockedVariables: { service: "api" },
        }),
    },
    {
      id: "dashboards-api DELETE /api/v1/dashboards/{uuid}/shares/{shareUuid}",
      params: { uuid: "dash-1", shareUuid: "share-1" },
      response: () => new Response(null, { status: 204 }),
      call: (c) => c.custd.dashboards.revokeDashboardShare("dash-1", "share-1"),
    },
    {
      id: "dashboards-api GET /api/v1/shared-dashboards/current",
      params: {},
      call: (c) => c.custd.publicReads.sharedDashboard("share-token-1"),
    },
    {
      id: "dashboards-api POST /api/v1/shared-dashboards/current/panels/{panelUuid}/query",
      params: { panelUuid: "panel-1" },
      call: (c) => c.custd.publicReads.querySharedDashboardPanel("share-token-1", "panel-1", panelQueryRequest),
    },
  ],
  decoded: [],
};
