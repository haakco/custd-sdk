import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AUTH_PROJECT_DOMAIN_PROBLEM_CODES,
  AUTH_PROJECT_DOMAIN_SETUP_STATES,
  AUTH_PROJECT_DOMAIN_SETUP_STEP_NAMES,
  AUTH_PROJECT_DOMAIN_SETUP_STEP_REASONS,
  AUTH_PROJECT_DOMAIN_SETUP_STEP_STATES,
  AUTH_PROJECT_DOMAIN_SETUP_USERS,
  AUTH_PROJECT_DOMAIN_STATUSES,
  type AuthProjectDomainBinding,
  CustdClient,
  CustdRequestError,
} from "./index";

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../../contract-fixtures/${name}`, import.meta.url), "utf8"));
}

function client(status: number, body: unknown): CustdClient {
  const answer = async () =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  return new CustdClient({
    baseUrl: "http://localhost:8080",
    getToken: () => "admin-token",
    fetch: answer as typeof fetch,
  });
}

function read(name: string): Promise<AuthProjectDomainBinding> {
  const binding = fixture("auth-domain-setup.json")[name];
  return client(200, binding).admin.authProjects.getEnvironmentAuthDomain("project-1", "environment-1");
}

describe("sign-in domain setup", () => {
  it("shows an accepted address without a slot as pending, with the step that waits and why", async () => {
    const binding = await read("waitingForSlot");

    expect(binding.slotRef).toBeUndefined();
    expect(binding.status).toBe("pending");
    expect(binding.setup?.state).toBe(AUTH_PROJECT_DOMAIN_SETUP_STATES.inProgress);
    expect(binding.setup?.slow).toBe(true);
    expect(binding.setup?.steps.map((step) => step.name)).toEqual(Object.values(AUTH_PROJECT_DOMAIN_SETUP_STEP_NAMES));
    expect(binding.setup?.steps[0]?.reason).toBe(AUTH_PROJECT_DOMAIN_SETUP_STEP_REASONS.capacityUnavailable);
    expect(binding.setup?.steps[1]).toEqual({ name: "service", state: "waiting" });
  });

  it("ends as ready, or as failed with a named step and reason", async () => {
    const ready = (await read("ready")).setup;
    expect(ready?.state).toBe(AUTH_PROJECT_DOMAIN_SETUP_STATES.ready);
    expect(ready?.finishedAt).toBe("2026-12-24T09:00:24Z");

    const failed = (await read("failed")).setup;
    expect(failed?.state).toBe(AUTH_PROJECT_DOMAIN_SETUP_STATES.failed);
    const step = failed?.steps.find((one) => one.state === AUTH_PROJECT_DOMAIN_SETUP_STEP_STATES.failed);
    expect(step?.name).toBe(AUTH_PROJECT_DOMAIN_SETUP_STEP_NAMES.address);
    expect(step?.reason).toBe(AUTH_PROJECT_DOMAIN_SETUP_STEP_REASONS.dnsRecordMissing);
  });

  it("tells whether people were restored when sign-in is turned on again", async () => {
    const again = (await read("setUpAgain")).setup;
    expect(again?.users).toBe(AUTH_PROJECT_DOMAIN_SETUP_USERS.restored);
    expect(again?.steps[0]?.reason).toBe(AUTH_PROJECT_DOMAIN_SETUP_STEP_REASONS.previousServiceRestoring);
    expect((await read("ready")).setup?.users).toBe(AUTH_PROJECT_DOMAIN_SETUP_USERS.empty);
    expect((await read("waitingForSlot")).setup?.users).toBeUndefined();
    expect((await read("removed")).status).toBe(AUTH_PROJECT_DOMAIN_STATUSES.retired);
  });

  it("reads an address without setup, and values a newer Custd adds", async () => {
    expect((await read("withoutSetup")).setup).toBeUndefined();
    expect((await read("addedLater")).setup?.steps[0]?.state).toBe("added-later");
  });
});

describe("login address limit refusal", () => {
  it("carries used and limit as numbers", async () => {
    const custd = client(409, fixture("auth-domain-limit-reached-problem.json"));

    const error = await custd.admin.authProjects
      .mintEnvironmentAuthDomain("project-1", "environment-1", { label: "acme" })
      .catch((caught: unknown) => caught);

    if (!(error instanceof CustdRequestError)) throw new Error(`want CustdRequestError, got ${String(error)}`);
    expect(error.code).toBe(AUTH_PROJECT_DOMAIN_PROBLEM_CODES.limitReached);
    expect(error.retryability).toBe("none");
    const used: number | undefined = error.problem?.used;
    const limit: number | undefined = error.problem?.limit;
    expect([used, limit]).toEqual([12, 10]);
  });

  it("carries when an address set up too often is possible again", async () => {
    const custd = client(409, fixture("auth-domain-set-up-too-often-problem.json"));

    const error = await custd.admin.authProjects
      .mintEnvironmentAuthDomain("project-1", "environment-1", { label: "acme" })
      .catch((caught: unknown) => caught);

    if (!(error instanceof CustdRequestError)) throw new Error(`want CustdRequestError, got ${String(error)}`);
    expect(error.code).toBe(AUTH_PROJECT_DOMAIN_PROBLEM_CODES.setUpTooOften);
    const retryAt: string | undefined = error.problem?.retryAt;
    expect(retryAt).toBe("2026-12-31T09:30:00Z");
    expect(error.problem?.used).toBeUndefined();
  });
});

describe("release of a sign-in address", () => {
  it("names the address with all digits of its creation time, or sends no body", async () => {
    const createdAt = "2026-12-24T01:02:03.456789Z";
    const bodies: unknown[] = [];
    const custd = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "admin-token",
      fetch: (async (_url: unknown, init?: RequestInit) => {
        bodies.push(init?.body);
        return new Response(JSON.stringify({ createdAt }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }) as typeof fetch,
    });
    const projects = custd.admin.authProjects;

    const current = await projects.releaseEnvironmentAuthDomain("project-1", "environment-1");
    await projects.releaseEnvironmentAuthDomain("project-1", "environment-1", { createdAt: current.createdAt });

    expect(bodies).toEqual([undefined, JSON.stringify({ createdAt })]);
  });
});
