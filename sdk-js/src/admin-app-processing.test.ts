import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { PROCESSING_MERGE_STRATEGIES, threeWayMerge } from "./admin-app-processing";
import type {
  AppProcessingConfig,
  AppProcessingCreateJobRequest,
  AppProcessingJob,
  AppProcessingJobList,
  AppProcessingMergeCandidatesRequest,
  AppProcessingStatus,
  AppProcessingUsage,
  UpdateAppProcessingConfigRequest,
} from "./admin-auth-project-calls";
import { CustdClient } from "./index";

type AppProcessingFixture = {
  createJobRequest: AppProcessingCreateJobRequest;
  jobQueued: AppProcessingJob;
  jobList: AppProcessingJobList;
  status: AppProcessingStatus;
  mergeCandidatesRequest: AppProcessingMergeCandidatesRequest;
  jobMerged: AppProcessingJob;
  config: AppProcessingConfig;
  updateConfigRequest: UpdateAppProcessingConfigRequest;
  usage: AppProcessingUsage;
};

const fixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/app-processing.json", import.meta.url), "utf8"),
) as AppProcessingFixture;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function newClient(fetchImpl: ReturnType<typeof vi.fn>): CustdClient {
  return new CustdClient({
    baseUrl: "http://localhost:8080",
    getToken: () => "app-server-token",
    fetch: fetchImpl as unknown as typeof fetch,
  });
}

describe("app processing server routes", () => {
  it("submits, lists, reads, checks status, and merges processing candidates", async () => {
    const orgId = fixture.createJobRequest.organisationId;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(fixture.jobQueued, 202))
      .mockResolvedValueOnce(jsonResponse(fixture.jobList, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.jobQueued, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.status, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.jobMerged, 201));
    const client = newClient(fetchImpl);

    const created = await client.admin.authProjects.createAppProcessingJob("env-1", fixture.createJobRequest);
    const list = await client.admin.authProjects.listAppProcessingJobs("env-1", orgId);
    const fetched = await client.admin.authProjects.getAppProcessingJob("env-1", "job-1", orgId);
    const status = await client.admin.authProjects.getAppProcessingStatus("env-1");
    const merged = await client.admin.authProjects.mergeAppProcessingCandidates(
      "env-1",
      fixture.mergeCandidatesRequest,
    );

    expect(created).toEqual(fixture.jobQueued);
    expect(list).toEqual(fixture.jobList);
    expect(fetched).toEqual(fixture.jobQueued);
    expect(status).toEqual(fixture.status);
    expect(merged).toEqual(fixture.jobMerged);

    const calls = fetchImpl.mock.calls.map(([url, init]) => [String(url), (init as RequestInit).method]);
    expect(calls).toEqual([
      ["http://localhost:8080/api/v1/processing/environments/env-1/jobs", "POST"],
      [
        `http://localhost:8080/api/v1/processing/environments/env-1/jobs?organisationId=${encodeURIComponent(orgId)}`,
        "GET",
      ],
      [
        `http://localhost:8080/api/v1/processing/environments/env-1/jobs/job-1?organisationId=${encodeURIComponent(orgId)}`,
        "GET",
      ],
      ["http://localhost:8080/api/v1/processing/environments/env-1/status", "GET"],
      ["http://localhost:8080/api/v1/processing/environments/env-1/candidates/merge", "POST"],
    ]);
  });

  it("reads and updates config, reads usage, and preserves extended job provenance fields", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(fixture.config, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.config, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.usage, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.jobList, 200));
    const client = newClient(fetchImpl);

    expect(await client.admin.authProjects.getAppProcessingConfig("env-1")).toEqual(fixture.config);
    expect(await client.admin.authProjects.updateAppProcessingConfig("env-1", fixture.updateConfigRequest)).toEqual(
      fixture.config,
    );
    expect(
      await client.admin.authProjects.getAppProcessingUsage("env-1", {
        month: "2026-12",
        organisationId: "org-1",
      }),
    ).toEqual(fixture.usage);
    await client.admin.authProjects.listAppProcessingJobs("env-1", "org-1", { limit: 10, offset: 20 });

    expect(fixture.jobMerged.engineUsed).toBe("tesseract");
    expect(fixture.jobMerged.fallbackReason).toBe("vision_not_opted_in");
    expect(fixture.jobMerged.classificationStatus).toBe("not_opted_in");

    const calls = fetchImpl.mock.calls.map(([url, init]) => [String(url), (init as RequestInit).method]);
    expect(calls).toEqual([
      ["http://localhost:8080/api/v1/processing/environments/env-1/config", "GET"],
      ["http://localhost:8080/api/v1/processing/environments/env-1/config", "PUT"],
      ["http://localhost:8080/api/v1/processing/environments/env-1/usage?month=2026-12&organisationId=org-1", "GET"],
      [
        "http://localhost:8080/api/v1/processing/environments/env-1/jobs?organisationId=org-1&limit=10&offset=20",
        "GET",
      ],
    ]);
  });

  it("performs deterministic threeWayMerge across strategies", () => {
    const base = "line1\r\nline2\rline3\nline4\nline5";
    const user = "line1\nline2-user\nline3\nline4-agreed\nline5-user";
    const reextract = "line1\nline2\nline3-new\nline4-agreed\nline5-new";

    const keepUser = threeWayMerge(base, user, reextract, PROCESSING_MERGE_STRATEGIES.keepUserEdits);
    expect(keepUser.hasConflicts).toBe(true);
    expect(keepUser.conflictCount).toBe(1);
    expect(keepUser.mergedText).toBe("line1\nline2-user\nline3-new\nline4-agreed\nline5-user");
    expect(keepUser.stats).toEqual({
      totalLines: 5,
      unchangedLines: 1,
      userEditedLines: 2,
      newResultLines: 1,
      conflictLines: 1,
    });

    const preferNew = threeWayMerge(base, user, reextract, PROCESSING_MERGE_STRATEGIES.preferNewResult);
    expect(preferNew.mergedText).toBe("line1\nline2-user\nline3-new\nline4-agreed\nline5-new");

    const manual = threeWayMerge(base, user, reextract, PROCESSING_MERGE_STRATEGIES.manual);
    expect(manual.mergedText).toContain("<<<<<<< USER_EDIT\nline5-user\n=======\nline5-new\n>>>>>>> NEW_RESULT");
    expect(manual.conflictDetails).toContain("Line 5: requires manual resolution");
  });
});
