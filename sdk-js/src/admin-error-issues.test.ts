import { describe, expect, it, vi } from "vitest";
import { ErrorIssueAdminClient } from "./admin-error-issue-calls.js";

const sampleSiteWire = {
  siteUuid: "site-1",
  companySlug: "acme",
  name: "Meridian",
  identityMode: "cookieless" as const,
  environment: "production",
  rateLimitPerMinute: 60,
  retentionDays: 90,
  enabled: true,
  captureErrorMessages: true,
  sendDefaultPii: false,
  managedByCustd: true,
  linkedAppEnvironmentId: "env-123",
  linkedAppName: "Meridian",
  linkedEnvironmentName: "production",
  allowedOrigins: null,
  allowedEnvironments: null,
};

type Fake = (...sent: unknown[]) => unknown;

/** A client whose requests reach the fakes without the arguments a call leaves out. */
function issueClient(request: Fake, respond: Fake = vi.fn()): ErrorIssueAdminClient {
  const sent = (...args: unknown[]) =>
    args.filter((arg, place) => arg !== undefined || args.slice(place).some((later) => later !== undefined));
  return new ErrorIssueAdminClient(
    async (...args) => request(...sent(...args)) as never,
    async (...args) => respond(...sent(...args)) as never,
  );
}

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
    const client = issueClient(request);
    const resp = await client.list({ appEnvironmentId: "env-123" });
    expect(request).toHaveBeenCalledWith("GET", "/error-issues?appEnvironmentId=env-123");
    expect(resp.issues[0]).toMatchObject({
      appEnvironmentId: "env-123",
      appName: "Meridian",
      environmentName: "production",
      affectedUsers: 42,
    });
    expect(resp.issues[1].appEnvironmentId).toBeNull();
    expect(resp.issues[1].appName).toBeNull();
    expect(resp.issues[1].environmentName).toBeNull();
    expect(resp.issues[1].affectedUsers).toBeNull();
    expect(resp.issues[1].environments).toEqual([]);
  });

  it("handles site linking, error-message capture, and environment server error sites", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({ ...sampleSiteWire, writeKey: "should-strip" })
      .mockResolvedValueOnce({
        suggestions: [{ siteUuid: "site-1", siteName: "Meridian", environment: "production", candidates: null }],
      })
      .mockResolvedValueOnce(sampleSiteWire)
      .mockResolvedValueOnce({ site: sampleSiteWire, created: true, writeKey: "site_pk_new" })
      .mockResolvedValueOnce({ writeKey: "site_pk_rot" })
      .mockResolvedValueOnce({ ...sampleSiteWire, enabled: false })
      .mockResolvedValueOnce({ environmentId: "env-123", recipients: null })
      .mockResolvedValueOnce({
        environmentId: "env-123",
        recipients: [{ userUuid: "u-1", name: "Ada", email: "ada@example.test" }],
      })
      .mockResolvedValueOnce({ updatedCount: 3 });

    const client = issueClient(request);

    const linked = await client.setSiteAppEnvironment("site-1", "env-123", "acme");
    expect(request).toHaveBeenNthCalledWith(1, "PUT", "/sites/site-1/app-environment?companySlug=acme", {
      environmentId: "env-123",
    });
    expect(linked).toMatchObject({
      siteUuid: "site-1",
      captureErrorMessages: true,
      sendDefaultPii: false,
      managedByCustd: true,
      linkedAppEnvironmentId: "env-123",
      linkedAppName: "Meridian",
      linkedEnvironmentName: "production",
      allowedOrigins: [],
      allowedEnvironments: [],
    });
    expect("writeKey" in linked).toBe(false);

    const suggestions = await client.listSiteAppLinkSuggestions("acme");
    expect(request).toHaveBeenNthCalledWith(2, "GET", "/sites/app-link-suggestions?companySlug=acme");
    expect(suggestions.suggestions[0].candidates).toEqual([]);

    const siteCapture = await client.setSiteErrorMessageCapture("site-1", true, "acme");
    expect(request).toHaveBeenNthCalledWith(3, "PUT", "/sites/site-1/error-message-capture?companySlug=acme", {
      enabled: true,
    });
    expect(siteCapture.allowedOrigins).toEqual([]);

    const ensured = await client.ensureEnvironmentServerErrorSite("env-123", "acme");
    expect(request).toHaveBeenNthCalledWith(
      4,
      "POST",
      "/admin/environments/env-123/server-error-site?companySlug=acme",
    );
    expect(ensured.created).toBe(true);
    expect(ensured.writeKey).toBe("site_pk_new");
    expect(ensured.site.allowedEnvironments).toEqual([]);

    const rotated = await client.rotateEnvironmentServerErrorSiteKey("env-123", "acme");
    expect(request).toHaveBeenNthCalledWith(
      5,
      "POST",
      "/admin/environments/env-123/server-error-site/rotate-key?companySlug=acme",
    );
    expect(rotated.writeKey).toBe("site_pk_rot");

    const toggled = await client.setEnvironmentServerErrorSiteEnabled("env-123", false, "acme");
    expect(request).toHaveBeenNthCalledWith(
      6,
      "PUT",
      "/admin/environments/env-123/server-error-site/enabled?companySlug=acme",
      { enabled: false },
    );
    expect(toggled.enabled).toBe(false);

    const emptyRecipients = await client.getEnvironmentAlertRecipients("env-123", "acme");
    expect(request).toHaveBeenNthCalledWith(7, "GET", "/admin/environments/env-123/alert-recipients?companySlug=acme");
    expect(emptyRecipients.recipients).toEqual([]);

    const updatedRecipients = await client.setEnvironmentAlertRecipients("env-123", ["u-1"], "acme");
    expect(request).toHaveBeenNthCalledWith(8, "PUT", "/admin/environments/env-123/alert-recipients?companySlug=acme", {
      memberUuids: ["u-1"],
    });
    expect(updatedRecipients.recipients).toEqual([{ userUuid: "u-1", name: "Ada", email: "ada@example.test" }]);

    const envCapture = await client.setEnvironmentErrorMessageCapture("env-123", true, "acme");
    expect(request).toHaveBeenNthCalledWith(
      9,
      "PUT",
      "/admin/environments/env-123/error-message-capture?companySlug=acme",
      {
        enabled: true,
      },
    );
    expect(envCapture.updatedCount).toBe(3);
  });

  it("handles source maps, release commits, and error issue exports", async () => {
    const mapSummary = {
      uuid: "sm-1",
      siteUuid: "site-1",
      releaseName: "1.2.3",
      artifactPath: "dist/app.js.map",
      contentSha256: "abc123",
      byteSize: 42,
      createdAt: "2026-12-21T00:00:00Z",
    };
    const commitSummary = {
      repository: "haakco/meridian",
      releaseName: "1.2.3",
      commitSha: "deadbeef",
      updatedAt: "2026-12-21T00:00:00Z",
    };
    const exportRecord = {
      uuid: "exp-1",
      format: "csv" as const,
      status: "completed" as const,
      issueCount: 7,
      createdAt: "2026-12-21T00:00:00Z",
    };
    const csvBytes = new TextEncoder().encode("uuid,title\niss-1,Boom\n");

    const request = vi
      .fn()
      .mockResolvedValueOnce({ sourceMaps: null, truncated: false })
      .mockResolvedValueOnce(mapSummary)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ deletedCount: 2 })
      .mockResolvedValueOnce(commitSummary)
      .mockResolvedValueOnce({ exports: null })
      .mockResolvedValueOnce(exportRecord)
      .mockResolvedValueOnce(exportRecord);
    const download = vi.fn().mockResolvedValueOnce(new Response(csvBytes));

    const client = issueClient(request, download);

    const maps = await client.listErrorSourceMaps({
      companySlug: "acme",
      siteUuid: "site-1",
      releaseName: "1.2.3",
    });
    expect(request).toHaveBeenNthCalledWith(
      1,
      "GET",
      "/error-sourcemaps?companySlug=acme&siteUuid=site-1&releaseName=1.2.3",
    );
    expect(maps).toEqual({ sourceMaps: [], truncated: false });

    const uploaded = await client.uploadErrorSourceMap(
      { siteUuid: "site-1", releaseName: "1.2.3", artifactPath: "dist/app.js.map", content: "{}" },
      "acme",
    );
    expect(request).toHaveBeenNthCalledWith(2, "POST", "/error-sourcemaps?companySlug=acme", {
      siteUuid: "site-1",
      releaseName: "1.2.3",
      artifactPath: "dist/app.js.map",
      content: "{}",
    });
    expect(uploaded.uuid).toBe("sm-1");

    await client.deleteErrorSourceMap("sm-1", "acme");
    expect(request).toHaveBeenNthCalledWith(3, "DELETE", "/error-sourcemaps/sm-1?companySlug=acme");

    const deletedByRelease = await client.deleteErrorSourceMapsByRelease({
      siteUuid: "site-1",
      releaseName: "1.2.3",
      companySlug: "acme",
    });
    expect(request).toHaveBeenNthCalledWith(
      4,
      "DELETE",
      "/error-sourcemaps/releases?siteUuid=site-1&releaseName=1.2.3&companySlug=acme",
    );
    expect(deletedByRelease.deletedCount).toBe(2);

    const commit = await client.upsertReleaseCommit(
      { repository: "haakco/meridian", releaseName: "1.2.3", commitSha: "deadbeef" },
      "acme",
    );
    expect(request).toHaveBeenNthCalledWith(5, "POST", "/releases/commits?companySlug=acme", {
      repository: "haakco/meridian",
      releaseName: "1.2.3",
      commitSha: "deadbeef",
    });
    expect(commit.commitSha).toBe("deadbeef");

    const exportsList = await client.listErrorIssueExports("acme");
    expect(request).toHaveBeenNthCalledWith(6, "GET", "/error-issues/exports?companySlug=acme");
    expect(exportsList.exports).toEqual([]);

    const createdExport = await client.createErrorIssueExport({ format: "csv", appEnvironmentId: "env-123" }, "acme");
    expect(request).toHaveBeenNthCalledWith(7, "POST", "/error-issues/exports?companySlug=acme", {
      format: "csv",
      appEnvironmentId: "env-123",
    });
    expect(createdExport.uuid).toBe("exp-1");

    const fetchedExport = await client.getErrorIssueExport("exp-1", "acme");
    expect(request).toHaveBeenNthCalledWith(8, "GET", "/error-issues/exports/exp-1?companySlug=acme");
    expect(fetchedExport.status).toBe("completed");

    const downloaded = await client.downloadErrorIssueExport("exp-1", "acme");
    expect(download).toHaveBeenCalledWith("GET", "/error-issues/exports/exp-1/download?companySlug=acme");
    expect(new TextDecoder().decode(downloaded)).toBe("uuid,title\niss-1,Boom\n");
  });

  it("manages site mobile error keys and mobile error intake kill-switch", async () => {
    const keyRecord = {
      keyUuid: "key-1",
      siteUuid: "site-1",
      name: "ios-prod",
      keyPrefix: "site_mk_abcd",
      enabled: true,
      createdAt: "2026-12-21T00:00:00Z",
      updatedAt: "2026-12-21T00:00:00Z",
    };
    const previousKey = {
      ...keyRecord,
      keyUuid: "key-0",
      expiresAt: "2026-12-22T00:00:00Z",
    };
    const request = vi
      .fn()
      .mockResolvedValueOnce({ keys: null, mobileErrorIntakeEnabled: true })
      .mockResolvedValueOnce({ keys: [keyRecord], mobileErrorIntakeEnabled: false })
      .mockResolvedValueOnce({ key: keyRecord, mobileKey: `site_mk_${"a".repeat(32)}` })
      .mockResolvedValueOnce({ key: keyRecord, mobileKey: `site_mk_${"b".repeat(32)}`, previousKey })
      .mockResolvedValueOnce({ key: keyRecord, mobileKey: `site_mk_${"c".repeat(32)}`, previousKey })
      .mockResolvedValueOnce({ ...keyRecord, enabled: false })
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ mobileErrorIntakeEnabled: false });

    const client = issueClient(request);

    const emptyList = await client.listSiteMobileErrorKeys("site-1", "acme");
    expect(request).toHaveBeenNthCalledWith(1, "GET", "/sites/site-1/mobile-error-keys?companySlug=acme");
    expect(emptyList).toEqual({ keys: [], mobileErrorIntakeEnabled: true });

    const list = await client.listSiteMobileErrorKeys("site-1");
    expect(request).toHaveBeenNthCalledWith(2, "GET", "/sites/site-1/mobile-error-keys");
    expect(list.keys[0].keyUuid).toBe("key-1");
    expect(list.keys[0].siteUuid).toBe("site-1");

    const created = await client.createSiteMobileErrorKey("site-1", { name: "ios-prod" }, "acme");
    expect(request).toHaveBeenNthCalledWith(3, "POST", "/sites/site-1/mobile-error-keys?companySlug=acme", {
      name: "ios-prod",
    });
    expect(created.key.keyUuid).toBe("key-1");
    expect(created.mobileKey).toMatch(/^site_mk_/u);

    const rotatedDefault = await client.rotateSiteMobileErrorKey("site-1", "key-1", undefined, "acme");
    expect(request).toHaveBeenNthCalledWith(
      4,
      "POST",
      "/sites/site-1/mobile-error-keys/key-1/rotate?companySlug=acme",
      {},
    );
    expect(rotatedDefault.previousKey.keyUuid).toBe("key-0");

    const rotatedCustom = await client.rotateSiteMobileErrorKey("site-1", "key-1", { overlapHours: 48 }, "acme");
    expect(request).toHaveBeenNthCalledWith(
      5,
      "POST",
      "/sites/site-1/mobile-error-keys/key-1/rotate?companySlug=acme",
      {
        overlapHours: 48,
      },
    );
    expect(rotatedCustom.key.keyUuid).toBe("key-1");

    await expect(client.rotateSiteMobileErrorKey("site-1", "key-1", { overlapHours: -1 })).rejects.toThrow(
      /0 and 168/u,
    );
    await expect(client.rotateSiteMobileErrorKey("site-1", "key-1", { overlapHours: 169 })).rejects.toThrow(
      /0 and 168/u,
    );
    await expect(client.rotateSiteMobileErrorKey("site-1", "key-1", { overlapHours: 1.5 })).rejects.toThrow(
      /0 and 168/u,
    );

    const disabled = await client.setSiteMobileErrorKeyEnabled("site-1", "key-1", false, "acme");
    expect(request).toHaveBeenNthCalledWith(
      6,
      "PUT",
      "/sites/site-1/mobile-error-keys/key-1/enabled?companySlug=acme",
      {
        enabled: false,
      },
    );
    expect(disabled.enabled).toBe(false);

    await client.revokeSiteMobileErrorKey("site-1", "key-1", "acme");
    expect(request).toHaveBeenNthCalledWith(7, "DELETE", "/sites/site-1/mobile-error-keys/key-1?companySlug=acme");

    const intake = await client.setSiteMobileErrorIntakeEnabled("site-1", false, "acme");
    expect(request).toHaveBeenNthCalledWith(8, "PUT", "/sites/site-1/mobile-error-intake?companySlug=acme", {
      enabled: false,
    });
    expect(intake).toEqual({ mobileErrorIntakeEnabled: false });
  });
});
