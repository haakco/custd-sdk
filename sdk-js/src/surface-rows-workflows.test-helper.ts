import type { RowArea } from "./surface-conformance.test-helper.js";

const env = { environmentUuid: "env-1" };
const review = { environmentUuid: "env-1", reviewUuid: "review-1" };
const run = { environmentUuid: "env-1", runUuid: "run-1" };

export const workflowRows: RowArea = {
  rows: [
    {
      id: "workflow-api GET /api/v1/workflows/environments",
      params: {},
      call: (c) => c.custd.workflows.listWorkflowEnvironments(),
    },
    {
      id: "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions",
      params: env,
      call: (c) => c.custd.workflows.listWorkflowDefinitions("env-1"),
    },
    {
      id: "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}",
      params: { ...env, workflowKey: "backup" },
      call: (c) => c.custd.workflows.getWorkflowDefinition("env-1", "backup"),
    },
    {
      id: "workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}",
      params: { ...env, workflowKey: "backup" },
      call: (c) =>
        c.custd.workflows.publishWorkflowDefinition("env-1", "backup", {
          name: "Backup",
          steps: [{ key: "copy", kind: "call", next: ["end"] }],
        }),
    },
    {
      id: "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/export",
      params: env,
      query: { reference: "site-42" },
      call: (c) => c.custd.workflows.exportWorkflowData("env-1", "site-42"),
    },
    {
      id: "workflow-api DELETE /api/v1/workflows/environments/{environmentUuid}/references/{reference}",
      params: { ...env, reference: "site-42" },
      call: (c) => c.custd.workflows.eraseWorkflowReference("env-1", "site-42"),
    },
    {
      id: "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs",
      params: env,
      query: { cursor: "run-9", limit: "10", status: "needs_attention", reference: "site-42", workflowKey: "backup" },
      call: (c) =>
        c.custd.workflows.listWorkflowRuns("env-1", {
          cursor: "run-9",
          limit: 10,
          status: "needs_attention",
          reference: "site-42",
          workflowKey: "backup",
        }),
    },
    {
      id: "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs",
      params: env,
      call: (c) =>
        c.custd.workflows.startWorkflowRun(
          "env-1",
          { workflowKey: "backup", input: { site: 42 }, reference: "site-42", uniqueKey: "backup-site-42" },
          { idempotencyKey: "start-1" },
        ),
    },
    {
      id: "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}",
      params: run,
      call: (c) => c.custd.workflows.getWorkflowRun("env-1", "run-1"),
    },
    {
      id: "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/cancel",
      params: run,
      call: (c) => c.custd.workflows.cancelWorkflowRun("env-1", "run-1"),
    },
    {
      id: "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/retry",
      params: run,
      call: (c) => c.custd.workflows.retryWorkflowRun("env-1", "run-1"),
    },
    {
      id: "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/steps",
      params: run,
      query: { cursor: "4", limit: "10" },
      call: (c) => c.custd.workflows.listWorkflowRunSteps("env-1", "run-1", { cursor: "4", limit: 10 }),
    },
    {
      id: "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/settings",
      params: env,
      call: (c) => c.custd.workflows.getWorkflowSettings("env-1"),
    },
    {
      id: "workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/settings",
      params: env,
      call: (c) =>
        c.custd.workflows.putWorkflowSettings("env-1", {
          callUrl: "https://hub.example.com/custd",
          enabled: true,
          maxConcurrentCalls: 5,
          retentionDays: 7,
        }),
    },
    {
      id: "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/settings/test",
      params: env,
      call: (c) => c.custd.workflows.testWorkflowSettings("env-1"),
    },
    {
      id: "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/signing-secret",
      params: env,
      call: (c) => c.custd.workflows.getWorkflowSigningSecret("env-1"),
    },
    {
      id: "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/signing-secret/rotate",
      params: env,
      call: (c) => c.custd.workflows.rotateWorkflowSigningSecret("env-1", { revokePrevious: true }),
    },
    {
      id: "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/usage",
      params: env,
      query: { days: "7" },
      call: (c) => c.custd.workflows.getWorkflowUsage("env-1", 7),
    },
    {
      id: "workflow-api GET /api/v1/workflows/runs",
      params: {},
      query: {
        cursor: "run-9",
        limit: "10",
        status: "running",
        reference: "site-42",
        workflowKey: "backup",
        environmentUuid: "env-1",
      },
      call: (c) =>
        c.custd.workflows.listCompanyWorkflowRuns({
          cursor: "run-9",
          limit: 10,
          status: "running",
          reference: "site-42",
          workflowKey: "backup",
          environmentUuid: "env-1",
        }),
    },
    {
      id: "workflow-api GET /api/v1/reviews",
      params: {},
      query: {
        cursor: "review-9",
        limit: "10",
        status: "waiting",
        typeKey: "flagged-file",
        reference: "site-42",
        fingerprint: "sha256:9f2c",
        answer: "safe",
        environmentUuid: "env-1",
      },
      call: (c) =>
        c.custd.reviews.listCompanyReviews({
          cursor: "review-9",
          limit: 10,
          status: "waiting",
          typeKey: "flagged-file",
          reference: "site-42",
          fingerprint: "sha256:9f2c",
          answer: "safe",
          environmentUuid: "env-1",
        }),
    },
    {
      id: "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/export",
      params: env,
      query: { reference: "site-42" },
      call: (c) => c.custd.reviews.exportReviews("env-1", "site-42"),
    },
    {
      id: "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items",
      params: env,
      query: {
        cursor: "review-9",
        limit: "10",
        status: "decided",
        typeKey: "flagged-file",
        reference: "site-42",
        fingerprint: "sha256:9f2c",
        answer: "safe",
      },
      call: (c) =>
        c.custd.reviews.listReviews("env-1", {
          cursor: "review-9",
          limit: 10,
          status: "decided",
          typeKey: "flagged-file",
          reference: "site-42",
          fingerprint: "sha256:9f2c",
          answer: "safe",
        }),
    },
    {
      id: "workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items",
      params: env,
      call: (c) =>
        c.custd.reviews.createReview("env-1", {
          typeKey: "flagged-file",
          reference: "site-42",
          fingerprint: "sha256:9f2c",
          title: "wp-content/a.php",
          evidence: [{ name: "Changed lines", text: "+ eval($x);" }],
        }),
    },
    {
      id: "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}",
      params: review,
      call: (c) => c.custd.reviews.getReview("env-1", "review-1"),
    },
    {
      id: "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions",
      params: review,
      query: { cursor: "decision-9", limit: "10" },
      call: (c) => c.custd.reviews.listReviewDecisions("env-1", "review-1", { cursor: "decision-9", limit: 10 }),
    },
    {
      id: "workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions",
      params: review,
      call: (c) => c.custd.reviews.decideReview("env-1", "review-1", { answer: "safe", reason: "A theme file." }),
    },
    {
      id: "workflow-api DELETE /api/v1/reviews/environments/{environmentUuid}/references/{reference}",
      params: { ...env, reference: "site-42" },
      call: (c) => c.custd.reviews.eraseReviewReference("env-1", "site-42"),
    },
    {
      id: "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types",
      params: env,
      call: (c) => c.custd.reviews.listReviewTypes("env-1"),
    },
    {
      id: "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}",
      params: { ...env, typeKey: "flagged-file" },
      call: (c) => c.custd.reviews.getReviewType("env-1", "flagged-file"),
    },
    {
      id: "workflow-api PUT /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}",
      params: { ...env, typeKey: "flagged-file" },
      call: (c) =>
        c.custd.reviews.declareReviewType("env-1", "flagged-file", {
          name: "Flagged file",
          answers: [{ key: "safe", name: "Safe" }],
          coversMatching: true,
        }),
    },
  ],
  decoded: [
    "workflow-api GET /api/v1/reviews",
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items",
    "workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items",
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}",
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions",
    "workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions",
    "workflow-api DELETE /api/v1/reviews/environments/{environmentUuid}/references/{reference}",
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types",
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}",
    "workflow-api PUT /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}",
    "workflow-api GET /api/v1/workflows/environments",
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions",
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}",
    "workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}",
    "workflow-api DELETE /api/v1/workflows/environments/{environmentUuid}/references/{reference}",
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs",
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs",
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}",
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/cancel",
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/retry",
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/steps",
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/settings",
    "workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/settings",
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/settings/test",
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/signing-secret",
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/signing-secret/rotate",
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/usage",
    "workflow-api GET /api/v1/workflows/runs",
  ],
};
