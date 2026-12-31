import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CUSTD_WORKFLOW_SIGNATURE_HEADER,
  CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER,
  MemoryWorkflowResultStore,
  type ReviewDecisionCall,
  WorkflowHandler,
  WorkflowRefusal,
  type WorkflowStepAnswer,
  type WorkflowStepCall,
} from "./index.js";

type SignatureFixture = { secret: string; ageSeconds?: number; body?: string };
type CallFixture = {
  body?: string;
  bodyBytes?: number;
  signature?: SignatureFixture | null;
  previousSignature?: SignatureFixture;
  step?: {
    answer?: WorkflowStepAnswer;
    outputTextLength?: number;
    positionTextLength?: number;
    progressMessageLength?: number;
    refuse?: string;
    fail?: string;
  };
  received?: WorkflowStepCall | ReviewDecisionCall;
  store?: "cannot_read" | "cannot_save";
  response: { status: number; body?: unknown; error?: string; message?: string };
  stepRuns: number;
  decisionRuns?: number;
  decisionFails?: string;
};
type HandlerFixture = {
  headers: { signature: string; previousSignature: string };
  secret: string;
  previousSecret: string;
  cases: { name: string; previousSecret?: boolean; without?: "step" | "decision"; calls: CallFixture[] }[];
};

const fixture: HandlerFixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/workflow-handler.json", import.meta.url), "utf8"),
);
const secrets: Record<string, string> = { current: fixture.secret, previous: fixture.previousSecret };

function sign(by: SignatureFixture | null | undefined, body: string): string | undefined {
  if (!by) return undefined;
  const signedAt = Math.floor(Date.now() / 1000) - (by.ageSeconds ?? 0);
  const digest = createHmac("sha256", secrets[by.secret] ?? by.secret).update(`${signedAt}.${by.body ?? body}`);
  return `t=${signedAt},v1=${digest.digest("hex")}`;
}

/** The app behind the handler: its step, its results and what it saw. */
class App extends MemoryWorkflowResultStore {
  call: CallFixture = { response: { status: 0 }, stepRuns: 0 };
  stepRuns = 0;
  decisionRuns = 0;
  received: WorkflowStepCall | ReviewDecisionCall | undefined;
  errors: unknown[] = [];

  override async find(repeatKey: string) {
    if (this.call.store === "cannot_read") throw new Error("database is down");
    return super.find(repeatKey);
  }

  override async save(repeatKey: string, answer: string) {
    if (this.call.store === "cannot_save") throw new Error("database is down");
    return super.save(repeatKey, answer);
  }

  step(call: WorkflowStepCall): WorkflowStepAnswer {
    this.stepRuns++;
    this.received = call;
    const {
      answer = {},
      outputTextLength,
      positionTextLength,
      progressMessageLength,
      refuse,
      fail,
    } = this.call.step ?? {};
    if (refuse) throw new WorkflowRefusal(refuse);
    if (fail) throw new Error(fail);
    const result: WorkflowStepAnswer = { ...answer };
    if (outputTextLength) result.output = "a".repeat(outputTextLength);
    if (positionTextLength) result.repeat = { ...result.repeat, position: "a".repeat(positionTextLength) };
    if (progressMessageLength) {
      result.progress = {
        done: result.progress?.done ?? 0,
        ...result.progress,
        message: "a".repeat(progressMessageLength),
      };
    }
    return result;
  }

  decision(call: ReviewDecisionCall): void {
    this.decisionRuns++;
    this.received = call;
    if (this.call.decisionFails) throw new Error(this.call.decisionFails);
  }
}

describe("WorkflowHandler", () => {
  it("names the headers Custd sends", () => {
    expect([CUSTD_WORKFLOW_SIGNATURE_HEADER, CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER]).toEqual([
      fixture.headers.signature,
      fixture.headers.previousSignature,
    ]);
  });

  it.each(fixture.cases)("$name", async ({ previousSecret, without, calls }) => {
    const app = new App();
    const handler = new WorkflowHandler({
      secret: fixture.secret,
      previousSecret: previousSecret ? fixture.previousSecret : undefined,
      results: app,
      step: without === "step" ? undefined : (call) => app.step(call),
      decision: without === "decision" ? undefined : (call) => app.decision(call),
      onError: (error) => app.errors.push(error),
    });
    for (const call of calls) {
      app.call = call;
      app.errors = [];
      const body = call.body ?? " ".repeat(call.bodyBytes ?? 0);
      const response = await handler.handle({
        signature: sign(call.signature === undefined ? { secret: "current" } : call.signature, body),
        previousSignature: sign(call.previousSignature, body),
        body: new TextEncoder().encode(body),
      });
      const { status, body: expected, error, message } = call.response;
      expect([response.status, app.stepRuns, app.decisionRuns]).toEqual([
        status,
        call.stepRuns,
        call.decisionRuns ?? 0,
      ]);
      const answer = JSON.parse(response.body);
      if (expected !== undefined) expect(answer).toEqual(expected);
      if (error) expect(answer).toEqual({ error, message: message ?? expect.any(String) });
      const hidden = call.step?.fail ?? call.decisionFails;
      if (hidden) expect(response.body).not.toContain(hidden);
      if (call.received) expect(app.received).toEqual(call.received);
      expect(app.errors).toHaveLength(status === 500 ? 1 : 0);
    }
  });

  it("needs its parts", () => {
    const app = new App();
    const step = (call: WorkflowStepCall) => app.step(call);
    expect(() => new WorkflowHandler({ secret: "s" })).toThrow("a step or a decision function");
    expect(() => new WorkflowHandler({ secret: "s", step })).toThrow("result store");
    expect(() => new WorkflowHandler({ secret: "", results: app, step })).toThrow("signing secret");
  });

  it("handles malformed requests, normalizes empty fields, rejects non-integer progress, and isolates onError", async () => {
    const validStep = JSON.stringify({
      type: "step",
      repeatKey: "run-1:1",
      attempt: 1,
      nextSteps: ["end"],
      runUuid: "run-1",
      workflowKey: "wf",
      workflowVersion: 1,
      stepKey: "s1",
      input: {},
    });
    const signed = (body: string) => ({
      signature: sign({ secret: "current" }, body),
      body: new TextEncoder().encode(body),
    });

    // Null/undefined/non-Uint8Array request -> 400 invalid_request
    const store = new MemoryWorkflowResultStore();
    const normalHandler = new WorkflowHandler({
      secret: fixture.secret,
      results: store,
      step: () => ({ output: null, next: "", repeat: { position: null, afterSeconds: 0 } }),
    });
    for (const bad of [null, undefined, { signature: "x", body: "not-bytes" }] as unknown[]) {
      const res = await normalHandler.handle(bad as Parameters<WorkflowHandler["handle"]>[0]);
      expect(res.status).toBe(400);
      expect(JSON.parse(res.body).error).toBe("invalid_request");
    }

    // Normalizes output: null, next: "", position: null, afterSeconds: 0 out before saving
    const normalizedRes = await normalHandler.handle(signed(validStep));
    expect(normalizedRes.status).toBe(200);
    expect(normalizedRes.body).toBe('{"repeat":{}}');
    expect(await store.find("run-1:1")).toBe('{"repeat":{}}');

    // Rejects NaN, Infinity, floats in progress.done / progress.total without saving
    for (const progress of [
      { done: Number.NaN },
      { done: Number.POSITIVE_INFINITY },
      { done: 1.5 },
      { done: 1, total: Number.NaN },
      { done: 1, total: 2.5 },
    ]) {
      const s = new MemoryWorkflowResultStore();
      const h = new WorkflowHandler({
        secret: fixture.secret,
        results: s,
        step: () => ({ progress }),
      });
      const res = await h.handle(signed(validStep));
      expect(res.status).toBe(500);
      expect(JSON.parse(res.body).error).toBe("invalid_answer");
      expect(await s.find("run-1:1")).toBeNull();
    }

    // A throwing onError never escapes handle()
    const throwingLoggerHandler = new WorkflowHandler({
      secret: fixture.secret,
      results: new MemoryWorkflowResultStore(),
      step: () => {
        throw new Error("boom");
      },
      onError: () => {
        throw new Error("logger failed");
      },
    });
    const res = await throwingLoggerHandler.handle(signed(validStep));
    expect(res.status).toBe(500);
    expect(JSON.parse(res.body).error).toBe("step_failed");
  });
});
