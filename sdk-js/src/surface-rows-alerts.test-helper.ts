import type { RowArea } from "./surface-conformance.test-helper.js";

const alertRuleRequest = {
  name: "High error rate",
  sourceType: "metric" as const,
  conditionType: "threshold" as const,
  severity: "critical" as const,
  queryConfig: { metric: "http.server.errors", aggregate: "rate" as const, serviceName: "api" },
  conditionConfig: { operator: "gt" as const, threshold: 0.05 },
  evalIntervalSeconds: 60,
  windowSeconds: 300,
};

const alertQuietTimeRequest = {
  name: "Overnight maintenance",
  timezone: "Africa/Johannesburg",
  daysOfWeek: [0, 6],
  startMinute: 0,
  endMinute: 360,
};

export const alertsRows: RowArea = {
  rows: [
    {
      id: "alerts-api GET /api/v1/alerts/active",
      params: {},
      query: { ruleUuid: "rule-1", state: "firing" },
      call: (c) => c.custd.alerts.listActiveAlerts({ ruleUuid: "rule-1", state: "firing" }),
    },
    {
      id: "alerts-api GET /api/v1/alerts/history",
      params: {},
      query: {
        ruleUuid: "rule-1",
        state: "firing",
        suppressedOnly: "true",
        from: "2026-11-20T06:00:00Z",
        to: "2026-11-21T06:00:00Z",
        limit: "50",
        offset: "0",
      },
      call: (c) =>
        c.custd.alerts.listAlertHistory({
          ruleUuid: "rule-1",
          state: "firing",
          suppressedOnly: true,
          from: "2026-11-20T06:00:00Z",
          to: "2026-11-21T06:00:00Z",
          limit: 50,
          offset: 0,
        }),
    },
    {
      id: "alerts-api GET /api/v1/alerts/quiet-times",
      params: {},
      call: (c) => c.custd.alerts.listAlertQuietTimes(),
    },
    {
      id: "alerts-api POST /api/v1/alerts/quiet-times",
      params: {},
      call: (c) => c.custd.alerts.createAlertQuietTime(alertQuietTimeRequest),
    },
    {
      id: "alerts-api GET /api/v1/alerts/quiet-times/{uuid}",
      params: { uuid: "qt-1" },
      call: (c) => c.custd.alerts.getAlertQuietTime("qt-1"),
    },
    {
      id: "alerts-api PATCH /api/v1/alerts/quiet-times/{uuid}",
      params: { uuid: "qt-1" },
      call: (c) => c.custd.alerts.updateAlertQuietTime("qt-1", { name: "Updated quiet time", enabled: true }),
    },
    {
      id: "alerts-api DELETE /api/v1/alerts/quiet-times/{uuid}",
      params: { uuid: "qt-1" },
      response: () => new Response(null, { status: 204 }),
      call: (c) => c.custd.alerts.deleteAlertQuietTime("qt-1"),
    },
    {
      id: "alerts-api GET /api/v1/alerts/rules",
      params: {},
      call: (c) => c.custd.alerts.listAlertRules(),
    },
    {
      id: "alerts-api POST /api/v1/alerts/rules",
      params: {},
      call: (c) => c.custd.alerts.createAlertRule(alertRuleRequest),
    },
    {
      id: "alerts-api POST /api/v1/alerts/rules/evaluate",
      params: {},
      call: (c) => c.custd.alerts.evaluateAlertRule(alertRuleRequest),
    },
    {
      id: "alerts-api GET /api/v1/alerts/rules/{uuid}",
      params: { uuid: "rule-1" },
      call: (c) => c.custd.alerts.getAlertRule("rule-1"),
    },
    {
      id: "alerts-api PATCH /api/v1/alerts/rules/{uuid}",
      params: { uuid: "rule-1" },
      call: (c) => c.custd.alerts.updateAlertRule("rule-1", { name: "Updated rule", enabled: true }),
    },
    {
      id: "alerts-api DELETE /api/v1/alerts/rules/{uuid}",
      params: { uuid: "rule-1" },
      response: () => new Response(null, { status: 204 }),
      call: (c) => c.custd.alerts.deleteAlertRule("rule-1"),
    },
    {
      id: "alerts-api POST /api/v1/alerts/rules/{uuid}/test",
      params: { uuid: "rule-1" },
      call: (c) => c.custd.alerts.testAlertRule("rule-1"),
    },
    {
      id: "alerts-api GET /api/v1/alerts/silences",
      params: {},
      query: { activeOnly: "true" },
      call: (c) => c.custd.alerts.listAlertSilences(true),
    },
    {
      id: "alerts-api POST /api/v1/alerts/silences",
      params: {},
      call: (c) =>
        c.custd.alerts.createAlertSilence({
          startsAt: "2026-11-20T06:00:00Z",
          endsAt: "2026-11-21T06:00:00Z",
          reason: "Planned maintenance",
          ruleUuid: "rule-1",
        }),
    },
    {
      id: "alerts-api GET /api/v1/alerts/silences/{uuid}",
      params: { uuid: "sil-1" },
      call: (c) => c.custd.alerts.getAlertSilence("sil-1"),
    },
    {
      id: "alerts-api DELETE /api/v1/alerts/silences/{uuid}",
      params: { uuid: "sil-1" },
      response: () => new Response(null, { status: 204 }),
      call: (c) => c.custd.alerts.revokeAlertSilence("sil-1"),
    },
  ],
  decoded: [],
};
