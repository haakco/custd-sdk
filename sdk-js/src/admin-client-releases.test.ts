import { describe, expect, it, vi } from "vitest";
import type { ClientRelease, ClientReleaseList, ClientReleaseSummary } from "./admin-auth-project-calls";
import { CustdClient } from "./index";

const base = "http://localhost:8080/api/v1/admin/auth-projects/p/environments/e/client-releases";

const summary: ClientReleaseSummary = {
  releaseId: "r",
  version: "1.2.0",
  state: "verified",
  fileCount: 1,
  totalBytes: 5,
  createdAt: "2026-12-12T00:00:00Z",
};

const release: ClientRelease = {
  ...summary,
  state: "verified",
  manifest: {
    schema: 1,
    releaseId: "r",
    releaseVersion: "1.2.0",
    createdAt: "2026-12-12T00:00:00Z",
    files: [{ os: "darwin", arch: "arm64", name: "app.bin", sha256: "abc", size: 5 }],
  },
};

function clientAnswering(body: unknown) {
  const fetchImpl = vi.fn().mockImplementation(async () => {
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  const client = new CustdClient({
    baseUrl: "http://localhost:8080",
    getToken: () => "admin-token",
    fetch: fetchImpl as unknown as typeof fetch,
  });
  return { authProjects: client.admin.authProjects, fetchImpl };
}

function sentLines(fetchImpl: ReturnType<typeof vi.fn>): string[] {
  return fetchImpl.mock.calls.map(([url, init]) => `${(init as RequestInit).method} ${String(url)}`);
}

describe("client releases", () => {
  it("lists with a limit, creates, uploads, verifies and withdraws at the environment paths", async () => {
    const list: ClientReleaseList = { releases: [summary] };
    const { authProjects, fetchImpl } = clientAnswering(list);

    await authProjects.listClientReleases("p", "e", 3);
    await authProjects.createClientRelease("p", "e", { version: "1.2.0", files: [] });
    await authProjects.uploadClientReleaseFile("p", "e", "r", "darwin", "arm64", "app.bin", new Uint8Array([1]));
    await authProjects.verifyClientRelease("p", "e", "r");
    await authProjects.withdrawClientRelease("p", "e", "r");

    expect(sentLines(fetchImpl)).toEqual([
      `GET ${base}?limit=3`,
      `POST ${base}`,
      `POST ${base}/r/files/darwin/arm64/app.bin`,
      `POST ${base}/r/verify`,
      `POST ${base}/r/withdraw`,
    ]);
  });

  it("reads a created release back with its manifest", async () => {
    const { authProjects } = clientAnswering(release);

    const created = await authProjects.createClientRelease("p", "e", { version: "1.2.0", files: [] });

    expect(created.manifest.releaseVersion).toBe("1.2.0");
    expect(created.state).toBe("verified");
  });
});

describe("native sign-in admin", () => {
  it("posts the declaration to the app's native-sign-in action with its Idempotency-Key", async () => {
    const { authProjects, fetchImpl } = clientAnswering({});
    const options = { idempotencyKey: "idem-1" };

    await authProjects.setAppNativeSignIn(
      "acme",
      { enabled: true, customScheme: "donewhen", expectedRevision: 3 },
      options,
    );

    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    const request = init as RequestInit;
    expect(`${request.method} ${String(url)}`).toBe("POST http://localhost:8080/api/v1/admin/apps/acme/native-sign-in");
    expect(JSON.parse(String(request.body))).toEqual({
      enabled: true,
      customScheme: "donewhen",
      expectedRevision: 3,
    });
    expect((request.headers as Record<string, string>)["Idempotency-Key"]).toBe("idem-1");
  });

  it("refuses without an Idempotency-Key before sending", async () => {
    const { authProjects, fetchImpl } = clientAnswering({});

    await expect(authProjects.setAppNativeSignIn("acme", { enabled: true, expectedRevision: 3 })).rejects.toThrow(
      /idempotency key/,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
