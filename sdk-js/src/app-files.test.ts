import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type {
  BucketObjectVersionPage,
  CreateEnvironmentBucketRequest,
  CreateFileDownloadGrantRequest,
  FileDownloadGrantResponse,
  FileUsageRecord,
  RestoreBucketObjectRequest,
  SetFileQuotaRequest,
} from "./app-files-calls";
import { MAX_IDEMPOTENCY_LOOKUP_KEYS } from "./app-files-checks";
import { CustdClient } from "./index";

type AppFilesFixture = {
  createGrantRequest: { ttlSeconds: number };
  usageRecord: FileUsageRecord;
  setQuotaRequest: SetFileQuotaRequest;
  lookupIdempotencyKeysRequest: { keys: string[] };
  restoreBucketObjectRequest: RestoreBucketObjectRequest;
};

const fixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/app-files.json", import.meta.url), "utf8"),
) as AppFilesFixture;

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

describe("AppFilesClient", () => {
  it("uploads with Idempotency-Key and X-Content-SHA256 headers and replaces content", async () => {
    const sha = "a".repeat(64);
    const bytes = new Uint8Array([10, 20, 30]);
    const fileRecord = {
      fileId: "file-1",
      companyId: "company-1",
      projectId: "project-1",
      environmentId: "env-1",
      organisationId: "org-1",
      profile: "document",
      originalFilename: "intake.pdf",
      declaredContentType: "application/pdf",
      detectedContentType: "application/pdf",
      byteSize: 3,
      sha256Hex: sha,
      currentVersionId: "ver-1",
      createdBySubject: "client:app",
      createdAt: "2026-12-18T12:00:00Z",
      updatedAt: "2026-12-18T12:00:00Z",
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(fileRecord, 201))
      .mockResolvedValueOnce(jsonResponse(fileRecord, 200));
    const client = newClient(fetchImpl);

    const uploaded = await client.files.uploadFile("org-1", bytes, {
      profile: "document",
      filename: "intake.pdf",
      declaredContentType: "application/pdf",
      idempotencyKey: "wm6:doc:1",
      contentSha256: sha,
    });
    expect(uploaded).toEqual(fileRecord);

    const replaced = await client.files.replaceFileContent("org-1", "file-1", bytes, {
      filename: "intake-v2.pdf",
      declaredContentType: "application/pdf",
      contentSha256: sha,
    });
    expect(replaced).toEqual(fileRecord);

    const [uploadUrl, uploadInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(uploadUrl).toBe(
      "http://localhost:8080/api/v1/files/organisations/org-1/files?profile=document&filename=intake.pdf&declaredContentType=application%2Fpdf",
    );
    expect(uploadInit.method).toBe("POST");
    const uploadHeaders = uploadInit.headers as Record<string, string>;
    expect(uploadHeaders["Idempotency-Key"]).toBe("wm6:doc:1");
    expect(uploadHeaders["X-Content-SHA256"]).toBe(sha);
    expect(uploadHeaders["Content-Type"]).toBe("application/octet-stream");

    const [replaceUrl, replaceInit] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect(replaceUrl).toBe(
      "http://localhost:8080/api/v1/files/organisations/org-1/files/file-1/content?filename=intake-v2.pdf&declaredContentType=application%2Fpdf",
    );
    expect(replaceInit.method).toBe("PUT");
    expect((replaceInit.headers as Record<string, string>)["X-Content-SHA256"]).toBe(sha);
  });

  it("handles download grants without auth header and reads usage including package limits", async () => {
    const grantReq: CreateFileDownloadGrantRequest = {
      disposition: "attachment",
      ttlSeconds: fixture.createGrantRequest.ttlSeconds,
    };
    const grantResp: FileDownloadGrantResponse = {
      grantToken: "grant-tok-1",
      downloadUrl: "/api/v1/files/downloads/grant-tok-1",
      disposition: "attachment",
      expiresAt: "2026-12-18T12:05:00Z",
    };
    const archiveBytes = new Uint8Array([31, 139, 8, 0]);
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(grantResp, 201))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { status: 200 }))
      .mockResolvedValueOnce(jsonResponse(fixture.usageRecord, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.usageRecord, 200))
      .mockResolvedValueOnce(new Response(archiveBytes, { status: 200 }));
    const client = newClient(fetchImpl);

    expect(await client.files.createDownloadGrant("org-1", "file-1", grantReq)).toEqual(grantResp);
    const downloaded = await client.files.downloadFile("grant-tok-1", {
      organisationId: "org-1",
      environmentId: "env-1",
    });
    expect(Array.from(downloaded)).toEqual([1, 2, 3]);

    const [, downloadInit] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect((downloadInit.headers as Record<string, string>).Authorization).toBeUndefined();

    const usage = await client.files.getFileUsage("org-1");
    expect(usage.packageMaxBytes).toBe(fixture.usageRecord.packageMaxBytes);
    expect(usage.packageMaxFiles).toBe(fixture.usageRecord.packageMaxFiles);

    expect(await client.files.setFileQuota("org-1", fixture.setQuotaRequest)).toEqual(fixture.usageRecord);
    const exported = await client.files.exportOrganisationFiles("org-1");
    expect(Array.from(exported)).toEqual(Array.from(archiveBytes));
  });

  it("rejects lookupIdempotencyKeys over 500 keys", async () => {
    const client = newClient(vi.fn());
    const tooMany = Array.from({ length: MAX_IDEMPOTENCY_LOOKUP_KEYS + 1 }, (_, i) => `k-${i}`);
    await expect(client.files.lookupIdempotencyKeys("org-1", tooMany)).rejects.toThrow(/500/);
  });

  it("bulkImportFiles chunks lookup at 500, skips existing and duplicates, bounds concurrency, and reports failures", async () => {
    const totalItems = 505;
    const items = Array.from({ length: totalItems }, (_, i) => ({
      idempotencyKey: i === 504 ? "key-0" : `key-${i}`,
      data: async () => new Uint8Array([i % 255]),
      filename: `f-${i}.bin`,
    }));

    const existingKeys = Array.from({ length: 499 }, (_, i) => `key-${i}`);
    let inFlight = 0;
    let maxInFlight = 0;
    const lookupSizes: number[] = [];

    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/lookup-idempotency")) {
        const body = JSON.parse(String(init?.body)) as { keys: string[] };
        lookupSizes.push(body.keys.length);
        const matches = body.keys
          .filter((k) => existingKeys.includes(k))
          .map((idempotencyKey) => ({ idempotencyKey, file: { fileId: idempotencyKey } }));
        return jsonResponse({ matches }, 200);
      }
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 10));
      const key = ((init?.headers ?? {}) as Record<string, string>)["Idempotency-Key"];
      inFlight -= 1;
      if (key === "key-502") {
        return jsonResponse(
          { title: "boom", status: 500, type: "about:blank", retryability: "none", nextAction: { action: "none" } },
          500,
        );
      }
      return jsonResponse({ fileId: key }, 201);
    });

    const client = newClient(fetchImpl);
    const result = await client.files.bulkImportFiles("org-1", items, { concurrency: 2 });

    expect(lookupSizes).toEqual([500, 4]); // 504 unique keys chunked at 500
    expect(maxInFlight).toBeLessThanOrEqual(2);
    expect(result.skipped).toBe(500); // 499 existing + 1 duplicate key-0
    expect(result.uploaded).toBe(4); // key-499, key-500, key-501, key-503
    expect(result.failed).toBe(1); // key-502
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.idempotencyKey).toBe("key-502");
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("manages environment buckets, versioning, object restore, and credentials", async () => {
    const bucketReq: CreateEnvironmentBucketRequest = {
      name: "client-exports",
      maximumBytes: 1024,
      versioning: "enabled",
      noncurrentRetentionDays: 14,
    };
    const bucketResp = {
      bucketId: "b-1",
      companyId: "c-1",
      projectId: "p-1",
      environmentId: "e-1",
      name: "client-exports",
      status: "ready",
      encryption: "aes256",
      createdBySubject: "client:app",
      createdAt: "2026-12-18T12:00:00Z",
      updatedAt: "2026-12-18T12:00:00Z",
    };
    const versionPage: BucketObjectVersionPage = {
      versions: [{ key: "a/b", versionId: "v1", isLatest: true, isDeleteMarker: false, size: 12 }],
      truncated: false,
    };
    const restoreResult = {
      key: fixture.restoreBucketObjectRequest.key,
      sourceVersionId: fixture.restoreBucketObjectRequest.versionId,
      restoredAt: "2026-12-18T12:05:00Z",
    };
    const issued = {
      credentialId: "cred-1",
      accessKeyId: "AKIAEXAMPLE",
      secretAccessKey: "secret-once",
      accessKeyHint: "AKIA...MPLE",
      state: "active",
      createdAt: "2026-12-18T12:00:00Z",
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(bucketResp, 201))
      .mockResolvedValueOnce(jsonResponse({ buckets: null }, 200))
      .mockResolvedValueOnce(jsonResponse(bucketResp, 200))
      .mockResolvedValueOnce(jsonResponse(bucketResp, 200))
      .mockResolvedValueOnce(jsonResponse(versionPage, 200))
      .mockResolvedValueOnce(jsonResponse(restoreResult, 200))
      .mockResolvedValueOnce(jsonResponse({ credentials: null }, 200))
      .mockResolvedValueOnce(jsonResponse(issued, 201))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = newClient(fetchImpl);

    expect(await client.files.createBucket("e-1", bucketReq)).toEqual(bucketResp);
    expect((await client.files.listBuckets("e-1")).buckets).toEqual([]);
    expect(await client.files.getBucket("e-1", "b-1")).toEqual(bucketResp);
    expect(await client.files.updateBucketVersioning("e-1", "b-1", { versioning: "enabled" })).toEqual(bucketResp);
    expect(await client.files.listBucketVersions("e-1", "b-1", { prefix: "a/", limit: 10 })).toEqual(versionPage);
    expect(await client.files.restoreBucketObject("e-1", "b-1", fixture.restoreBucketObjectRequest)).toEqual(
      restoreResult,
    );
    expect((await client.files.listBucketCredentials("e-1", "b-1")).credentials).toEqual([]);
    expect(await client.files.issueBucketCredential("e-1", "b-1")).toEqual(issued);
    await client.files.revokeBucketCredential("e-1", "b-1", "cred-1");
    await client.files.deleteBucket("e-1", "b-1");
  });
});
