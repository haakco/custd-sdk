import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  type AppHostingBucketObjectRestore,
  type AppHostingBucketObjectVersionPage,
  AppHostingClient,
  type AppHostingDatabaseExportList,
  type AppHostingDeclaration,
  type AppHostingDomainList,
  type AppHostingResourceStatus,
  type AppHostingStatus,
} from "./app-hosting";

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

    await expect(client.remove(env, " ")).rejects.toThrow(/confirmation/);
    const answer = await client.remove(env, "env-1");

    expect(sent).toEqual(["DELETE /app-hosting/companies/acme/environments/env-1?confirm=env-1"]);
    expect(answer.removal?.reference).toBe("ref-1");
  });
});

describe("AppHostingClient log history, database restore, and schedules", () => {
  it("sends log-history query, database restore body, and schedule actions", async () => {
    const sent: Array<{ method: string; path: string; body?: unknown }> = [];
    const client = new AppHostingClient(async <T>(method: string, path: string, body?: unknown) => {
      sent.push({ method, path, body });
      return {} as T;
    });

    await client.getAppHostingLogHistory(env, {
      start: "2026-12-08T10:00:00Z",
      end: "2026-12-08T11:00:00Z",
      limit: 50,
    });
    await expect(client.requestAppHostingDatabaseRestore(env, { exportId: " ", confirm: true })).rejects.toThrow(
      /export id/,
    );
    await client.requestAppHostingDatabaseRestore(env, { exportId: "exp-1", confirm: true });
    await expect(client.getAppHostingDatabaseRestore(env, " ")).rejects.toThrow(/restore id/);
    await client.getAppHostingDatabaseRestore(env, "res-1");
    await client.listAppHostingSchedules(env);
    await expect(client.getAppHostingScheduleRunLog(env, " ")).rejects.toThrow(/run name/);
    await client.getAppHostingScheduleRunLog(env, "run-1");
    await expect(client.pauseAppHostingSchedule(env, " ")).rejects.toThrow(/key/);
    await client.pauseAppHostingSchedule(env, "cleanup");
    await client.resumeAppHostingSchedule(env, "cleanup");
    await client.runAppHostingScheduleNow(env, "cleanup");

    expect(sent).toEqual([
      {
        method: "GET",
        path: "/app-hosting/companies/acme/environments/env-1/log-history?start=2026-12-08T10%3A00%3A00Z&end=2026-12-08T11%3A00%3A00Z&limit=50",
        body: undefined,
      },
      {
        method: "POST",
        path: "/app-hosting/companies/acme/environments/env-1/database-restores",
        body: { exportId: "exp-1", confirm: true },
      },
      {
        method: "GET",
        path: "/app-hosting/companies/acme/environments/env-1/database-restores/res-1",
        body: undefined,
      },
      {
        method: "GET",
        path: "/app-hosting/companies/acme/environments/env-1/schedules",
        body: undefined,
      },
      {
        method: "GET",
        path: "/app-hosting/companies/acme/environments/env-1/schedules/runs/run-1/log",
        body: undefined,
      },
      {
        method: "POST",
        path: "/app-hosting/companies/acme/environments/env-1/schedules/cleanup/pause",
        body: undefined,
      },
      {
        method: "POST",
        path: "/app-hosting/companies/acme/environments/env-1/schedules/cleanup/resume",
        body: undefined,
      },
      {
        method: "POST",
        path: "/app-hosting/companies/acme/environments/env-1/schedules/cleanup/run",
        body: undefined,
      },
    ]);
  });
});

describe("AppHostingClient.domains", () => {
  it("reads the company domain whose record proves a name, and a domain without one", async () => {
    const list: AppHostingDomainList = {
      domains: [
        {
          id: "d1",
          hostname: "app.example.com",
          target: "pages",
          state: "proof_needed",
          main: true,
          companyDomain: "example.com",
          records: [
            {
              purpose: "ownership",
              type: "TXT",
              name: "_custd-challenge.example.com",
              value: "custd-domain-verification=tok",
            },
          ],
        },
        { id: "d2", hostname: "api.example.org", target: "server", state: "proof_needed", main: false, records: [] },
      ],
    };
    const client = new AppHostingClient(async <T>() => JSON.parse(JSON.stringify(list)) as T);

    const answer = await client.domains(env);

    expect(answer.domains[0]?.companyDomain).toBe("example.com");
    expect(answer.domains[0]?.records[0]?.name).toBe("_custd-challenge.example.com");
    expect(answer.domains[1]?.companyDomain).toBeUndefined();
    expect(answer.domains[1]?.records).toEqual([]);
  });
});

describe("AppHostingClient.databaseExports", () => {
  it("reads sourceLabel, capturedAt, and restorable and decodes older exports without them", async () => {
    const list: AppHostingDatabaseExportList = {
      exports: [
        {
          id: "exp-1",
          status: "ready",
          format: "pg_dump_custom",
          restoreTool: "pg_restore",
          downloadable: true,
          sourceLabel: "scheduled-backup",
          capturedAt: "2026-12-15T10:30:00Z",
          restorable: true,
        },
        {
          id: "exp-2",
          status: "ready",
          format: "pg_dump_custom",
          restoreTool: "pg_restore",
          downloadable: true,
          restorable: false,
        },
      ],
    };
    const client = new AppHostingClient(async <T>() => JSON.parse(JSON.stringify(list)) as T);

    const answer = await client.databaseExports(env);

    expect(answer.exports[0]?.sourceLabel).toBe("scheduled-backup");
    expect(answer.exports[0]?.capturedAt).toBe("2026-12-15T10:30:00Z");
    expect(answer.exports[0]?.restorable).toBe(true);
    expect(answer.exports[1]?.sourceLabel).toBeUndefined();
    expect(answer.exports[1]?.capturedAt).toBeUndefined();
    expect(answer.exports[1]?.restorable).toBe(false);
  });
});

describe("AppHostingClient org databases and nvme_managed storage", () => {
  it("loads the contract fixture and routes all 8 org-database methods", async () => {
    const fixture = JSON.parse(
      readFileSync(new URL("../../contract-fixtures/app-hosting.json", import.meta.url), "utf8"),
    ) as {
      declaration: AppHostingDeclaration;
      scopedRestoreRequest: { recoveryTargetTime?: string; confirm: boolean };
      retireRequest: { retainDays?: number; confirm: boolean };
    };
    expect(fixture.declaration.database?.perOrganisation).toBe(true);
    expect(fixture.declaration.database?.storageGib).toBe(8);
    expect(fixture.declaration.storage?.[0]?.mountPath).toBe("/data/scratch");

    const calls: string[] = [];
    const client = new AppHostingClient(async <T>(method: string, path: string) => {
      calls.push(`${method} ${path}`);
      return {} as T;
    });

    await client.listAppHostingOrgDatabases(env);
    await expect(client.ensureAppHostingOrgDatabase(env, " ")).rejects.toThrow(/organisation uuid/);
    await client.ensureAppHostingOrgDatabase(env, "org-1");
    await client.getAppHostingOrgDatabase(env, "org-1");
    await client.startAppHostingOrgDatabaseFleetMigration(env, "5");
    await client.getAppHostingOrgDatabaseFleetMigration(env, "mig-1");
    await client.retryAppHostingOrgDatabaseFleetMigration(env, "mig-1");
    await client.restoreAppHostingOrgDatabase(env, "org-1", fixture.scopedRestoreRequest);
    await client.retireAppHostingOrgDatabase(env, "org-1", fixture.retireRequest);

    expect(calls).toHaveLength(8);
    expect(calls[7]).toBe("POST /app-hosting/companies/acme/environments/env-1/org-databases/org-1/retire");
  });
});

describe("AppHostingClient bucket versioning and object recovery", () => {
  it("lists bucket versions with query parameters, restores objects, and decodes bucket versioning status", async () => {
    const sent: Array<{ method: string; path: string; body?: unknown }> = [];
    const page: AppHostingBucketObjectVersionPage = {
      versions: [
        {
          key: "uploads/a.pdf",
          versionId: "v1",
          isLatest: true,
          isDeleteMarker: false,
          size: 42,
          lastModified: "2026-12-17T06:00:00Z",
          etag: '"abc"',
        },
      ],
      nextKeyMarker: "uploads/a.pdf",
      nextVersionIdMarker: "v1",
      truncated: true,
    };
    const restoreResult: AppHostingBucketObjectRestore = {
      key: "uploads/a.pdf",
      sourceVersionId: "v1",
      restoredVersionId: "v2",
      etag: '"abc"',
      restoredAt: "2026-12-17T06:05:00Z",
    };
    const resources: AppHostingResourceStatus = {
      databases: [],
      buckets: [
        {
          name: "b1",
          status: "ready",
          capacityBytes: 1073741824,
          usageStale: false,
          versioning: {
            mode: "enabled",
            noncurrentRetentionDays: 30,
            state: "applied",
            appliedMode: "enabled",
            appliedRetentionDays: 30,
            appliedAt: "2026-12-17T06:00:00Z",
          },
        },
      ],
    };

    const client = new AppHostingClient(async <T>(method: string, path: string, body?: unknown) => {
      sent.push({ method, path, body });
      if (path.includes("/bucket/versions")) return page as T;
      if (path.includes("/bucket/restore")) return restoreResult as T;
      return resources as T;
    });

    await expect(client.listAppHostingBucketVersions(env, { limit: -1 })).rejects.toThrow(/limit/);
    const listed = await client.listAppHostingBucketVersions(env, {
      prefix: "uploads/",
      keyMarker: "uploads/a",
      versionIdMarker: "v0",
      limit: 25,
    });
    expect(listed.truncated).toBe(true);
    expect(listed.versions[0]?.versionId).toBe("v1");

    await expect(
      client.restoreAppHostingBucketObject(env, { key: " ", versionId: "v1", confirm: true }),
    ).rejects.toThrow(/key/);
    await expect(
      client.restoreAppHostingBucketObject(env, { key: "uploads/a.pdf", versionId: " ", confirm: true }),
    ).rejects.toThrow(/version id/);
    const restored = await client.restoreAppHostingBucketObject(env, {
      key: "uploads/a.pdf",
      versionId: "v1",
      confirm: true,
    });
    expect(restored.restoredVersionId).toBe("v2");

    const res = await client.resources(env);
    expect(res.buckets[0]?.versioning?.state).toBe("applied");

    const decl: AppHostingDeclaration = {
      bucket: { packageGib: 10, versioning: "enabled", noncurrentRetentionDays: 30 },
      server: {
        repositorySelectionUuid: "sel-1",
        runtime: "node",
        installCommand: ["npx", "--yes", "pnpm@12.18.0", "install", "--frozen-lockfile"],
        runCommand: ["node", "server.js"],
        healthPath: "/health",
        resources: { cpuRequestMillicores: 100, memoryRequestMib: 128 },
        port: 8080,
      },
    };
    expect(decl.bucket?.versioning).toBe("enabled");
    expect(decl.bucket?.noncurrentRetentionDays).toBe(30);
    expect(decl.server.installCommand).toHaveLength(5);

    expect(sent).toEqual([
      {
        method: "GET",
        path: "/app-hosting/companies/acme/environments/env-1/bucket/versions?prefix=uploads%2F&keyMarker=uploads%2Fa&versionIdMarker=v0&limit=25",
        body: undefined,
      },
      {
        method: "POST",
        path: "/app-hosting/companies/acme/environments/env-1/bucket/restore",
        body: { key: "uploads/a.pdf", versionId: "v1", confirm: true },
      },
      {
        method: "GET",
        path: "/app-hosting/companies/acme/environments/env-1/resources",
        body: undefined,
      },
    ]);
  });
});
