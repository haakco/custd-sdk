import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  type AppProcessingCreateJobRequest,
  type AppProcessingJob,
  type AppProcessingJobList,
  type AppProcessingMergeCandidatesRequest,
  type AppProcessingStatus,
  PROCESSING_MERGE_STRATEGIES,
  threeWayMerge,
} from "./admin-app-processing";
import { CustdClient } from "./index";

type AppProcessingFixture = {
  createJobRequest: AppProcessingCreateJobRequest;
  jobQueued: AppProcessingJob;
  jobList: AppProcessingJobList;
  status: AppProcessingStatus;
  mergeCandidatesRequest: AppProcessingMergeCandidatesRequest;
  jobMerged: AppProcessingJob;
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

    const created = await client.admin.authProjects.createAppProcessingJob("meridian", fixture.createJobRequest);
    const list = await client.admin.authProjects.listAppProcessingJobs("meridian", orgId);
    const fetched = await client.admin.authProjects.getAppProcessingJob("meridian", "job-1", orgId);
    const status = await client.admin.authProjects.getAppProcessingStatus("meridian");
    const merged = await client.admin.authProjects.mergeAppProcessingCandidates(
      "meridian",
      fixture.mergeCandidatesRequest,
    );

    expect(created).toEqual(fixture.jobQueued);
    expect(list).toEqual(fixture.jobList);
    expect(fetched).toEqual(fixture.jobQueued);
    expect(status).toEqual(fixture.status);
    expect(merged).toEqual(fixture.jobMerged);

    const calls = fetchImpl.mock.calls.map(([url, init]) => [String(url), (init as RequestInit).method]);
    expect(calls).toEqual([
      ["http://localhost:8080/api/v1/app-processing/meridian/jobs", "POST"],
      [`http://localhost:8080/api/v1/app-processing/meridian/jobs?organisationId=${encodeURIComponent(orgId)}`, "GET"],
      [
        `http://localhost:8080/api/v1/app-processing/meridian/jobs/job-1?organisationId=${encodeURIComponent(orgId)}`,
        "GET",
      ],
      ["http://localhost:8080/api/v1/app-processing/meridian/status", "GET"],
      ["http://localhost:8080/api/v1/app-processing/meridian/candidates/merge", "POST"],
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
