import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CustdClient, DURABLE_JOB_PROBLEM_CODES } from "../index.js";
import { FakeCustd } from "./fake-custd.js";

type Step = {
  name: string;
  advanceSeconds?: number;
  setJobStatus?: { job: string; status: string };
  request: { method: string; path: string; body?: unknown };
  response: {
    status: number;
    equals?: Record<string, unknown>;
    differs?: Record<string, unknown>;
    absent?: string[];
    save?: Record<string, string>;
  };
};

describe("FakeCustd durable jobs and customer webhooks", () => {
  it.each(["fake-durable-jobs", "fake-customer-webhooks"])("answers the shared contract in %s.json", async (file) => {
    const fixture: { environmentId: string; startUnix: number; steps: Step[] } = JSON.parse(
      readFileSync(new URL(`../../../contract-fixtures/${file}.json`, import.meta.url), "utf8"),
    );
    let nowMs = fixture.startUnix * 1000;
    const fake = new FakeCustd({ environmentId: fixture.environmentId, now: () => nowMs });
    const saved = new Map([["environmentId", fixture.environmentId]]);
    const fill = <T>(value: T): T | string =>
      typeof value === "string" ? value.replace(/\{(\w+)\}/g, (_, name) => saved.get(name) ?? "") : value;

    expect(fixture.steps.length).toBeGreaterThan(0);
    for (const { name, advanceSeconds = 0, setJobStatus, request, response } of fixture.steps) {
      nowMs += advanceSeconds * 1000;
      if (setJobStatus) fake.setJobStatus(fill(setJobStatus.job), setJobStatus.status);
      const answer = await fake.fetch(`${fake.origin}${fill(request.path)}`, {
        method: request.method,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
      });
      const body = (await answer.json()) as Record<string, unknown>;

      expect(answer.status, `${name}: ${JSON.stringify(body)}`).toBe(response.status);
      for (const [field, value] of Object.entries(response.equals ?? {})) {
        expect(body[field], `${name}: ${field}`).toEqual(fill(value));
      }
      for (const [field, value] of Object.entries(response.differs ?? {})) {
        expect(body[field], `${name}: ${field}`).toBeTruthy();
        expect(body[field], `${name}: ${field}`).not.toEqual(fill(value));
      }
      for (const field of response.absent ?? []) expect(body, name).not.toHaveProperty(field);
      for (const [key, field] of Object.entries(response.save ?? {})) saved.set(key, String(body[field]));
    }
  });

  it("refuses to set the status of an unknown job", () => {
    expect(() => new FakeCustd().setJobStatus("missing", "running")).toThrow("missing");
  });

  it("rotates through the app client with an override", async () => {
    const fake = new FakeCustd();
    const { jobs } = new CustdClient({
      baseUrl: fake.apiBaseUrl,
      getToken: () => "fake-token",
      fetch: fake.fetch,
      environmentId: fake.environmentId,
    }).app;
    const first = await jobs.rotateSigningSecret();
    await expect(jobs.rotateSigningSecret()).rejects.toMatchObject({
      status: 409,
      code: DURABLE_JOB_PROBLEM_CODES.signingSecretRotationInProgress,
    });
    expect((await jobs.rotateSigningSecret({ force: true })).previousSigningSecret).toBe(first.signingSecret);
    expect((await jobs.rotateSigningSecret({ revokePrevious: true })).previousSigningSecret).toBeUndefined();
  });
});
