import { describe, expect, it } from "vitest";
import { AppHostingClient, type AppHostingStatus } from "./app-hosting";

const env = { companySlug: "acme", projectEnvironmentUuid: "env-1" };

describe("AppHostingClient.remove", () => {
  it("names the environment it removes and returns the status with its receipt", async () => {
    const sent: string[] = [];
    const status: AppHostingStatus = {
      state: "removing",
      declaredRevision: 1,
      appliedRevision: 1,
      attempts: 0,
      deployPending: false,
      removalRequested: true,
      running: false,
      removal: { reference: "ref-1", dataRecoverableUntil: "2027-01-01T00:00:00Z" },
    };
    const client = new AppHostingClient(async <T>(method: string, path: string) => {
      sent.push(`${method} ${path}`);
      return status as T;
    });

    expect(() => client.remove(env, " ")).toThrow(/confirmation/);
    const answer = await client.remove(env, "env-1");

    expect(sent).toEqual(["DELETE /app-hosting/companies/acme/environments/env-1?confirm=env-1"]);
    expect(answer.removal?.reference).toBe("ref-1");
  });
});
