import { describe, expect, it, vi } from "vitest";
import { ErrorIssueAdminClient } from "./admin-error-issues.js";

describe("ErrorIssueAdminClient", () => {
  it("sends appEnvironmentId filter and decodes optional app fields with defaults", async () => {
    const request = vi.fn().mockResolvedValue({
      openCount: 2,
      issues: [
        {
          uuid: "iss-1",
          siteUuid: "site-1",
          siteName: "App",
          fingerprint: "fp-1",
          title: "Boom",
          exceptionType: "Error",
          culprit: "handler.ts",
          platform: "javascript",
          state: "open",
          eventCount: 5,
          environments: ["production"],
          firstSeenAt: "2026-12-21T00:00:00Z",
          lastSeenAt: "2026-12-21T01:00:00Z",
          firstRelease: "1.0.0",
          lastRelease: "1.0.1",
          appEnvironmentId: "env-123",
          appName: "Meridian",
          environmentName: "production",
          affectedUsers: 42,
        },
        {
          uuid: "iss-2",
          siteUuid: "site-1",
          siteName: "App",
          fingerprint: "fp-2",
          title: "Old",
          exceptionType: "Error",
          culprit: "old.ts",
          platform: "javascript",
          state: "open",
          eventCount: 1,
          environments: null,
          firstSeenAt: "2026-12-21T00:00:00Z",
          lastSeenAt: "2026-12-21T01:00:00Z",
          firstRelease: "1.0.0",
          lastRelease: "1.0.0",
          appEnvironmentId: null,
          appName: null,
          environmentName: null,
          affectedUsers: null,
        },
      ],
    });
    const client = new ErrorIssueAdminClient(request);
    const resp = await client.list({ appEnvironmentId: "env-123" });
    expect(request).toHaveBeenCalledWith("GET", "/error-issues?appEnvironmentId=env-123");
    expect(resp.issues[0]).toMatchObject({
      appEnvironmentId: "env-123",
      appName: "Meridian",
      environmentName: "production",
      affectedUsers: 42,
    });
    expect(resp.issues[1].appEnvironmentId).toBeUndefined();
    expect(resp.issues[1].appName).toBeUndefined();
    expect(resp.issues[1].environmentName).toBeUndefined();
    expect(resp.issues[1].affectedUsers).toBe(0);
    expect(resp.issues[1].environments).toEqual([]);
  });
});
