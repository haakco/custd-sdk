import { describe, expect, it } from "vitest";
import { APP_EVENT_OUTCOMES, HOSTED_APP_STATUSES, startHostedApp } from "../hosted-app.js";
import { FakeCustd, signInWithFake } from "../testing.js";

describe("FakeCustd hosted app", () => {
  it("starts a hosted app and signs a user in through the real PKCE flow", async () => {
    const fake = new FakeCustd();
    const start = await startHostedApp(fake.hostedAppOptions());
    if (start.status !== HOSTED_APP_STATUSES.ready) throw start.error;
    expect(start.app.problems).toEqual([]);
    const signIn = start.app.signIn;
    if (!signIn) throw new Error("sign-in did not start");

    const session = await signInWithFake(fake, signIn, "alice");
    expect(session.accessToken).toBe("alice");
  });

  it("starts tracking and error capture as recorders, with nothing sent and no page hooks", async () => {
    const fake = new FakeCustd();
    const start = await startHostedApp(fake.hostedAppOptions());
    if (start.status !== HOSTED_APP_STATUSES.ready) throw start.error;

    const outcome = await start.app.trackAppEvent("task-done", { tasks: 3 });
    const captured = await start.app.errorCapture?.captureException({ error: new TypeError("x"), mode: "handled" });
    start.app.stop();

    expect(start.app.problems).toEqual([]);
    expect(outcome).toBe(APP_EVENT_OUTCOMES.tracked);
    expect(captured?.outcome).toBe("accepted");
    expect(fake.trackedEvents).toEqual([{ eventTypeSlug: "task-done", payload: { tasks: 3 } }]);
    expect(fake.capturedErrors).toEqual([{ exceptionType: "TypeError", mode: "handled" }]);
    expect(await start.app.trackAppEvent("task-done", { tasks: 4 })).toBe(APP_EVENT_OUTCOMES.trackingOff);
  });

  it("answers 404 for unknown routes", () => {
    const fake = new FakeCustd();
    const answer = fake.handle({ method: "GET", url: `${fake.apiBaseUrl}/api/v1/unknown`, headers: {}, body: null });
    expect(answer.status).toBe(404);
  });
});
