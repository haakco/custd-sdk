import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";

type BrowserManifest = {
  file: string;
  sha256: string;
  bytes: number;
  gzipBytes: number;
  sdkVersion: string;
};

/**
 * Guards the published artifact. The package ships `files: ["dist"]`, so the
 * build must not emit test files into `dist` — otherwise consumers receive
 * compiled `*.test.js` that import `vitest`, a devDependency they don't have.
 */
describe("published package integrity", () => {
  const readJson = (relative: string): Record<string, unknown> =>
    JSON.parse(readFileSync(new URL(relative, import.meta.url), "utf8"));

  it("keeps the JS SDK available in GitHub source archives", () => {
    const gitattributes = readFileSync(new URL("../../.gitattributes", import.meta.url), "utf8");

    expect(gitattributes).not.toMatch(/^\/sdk-js\s+export-ignore$/m);
  });

  it("ships only the dist directory", () => {
    const pkg = readJson("../package.json");
    expect(pkg.files).toEqual(["dist"]);
  });

  it("offers error capture on its own, so a mobile bundle does not carry the whole SDK", async () => {
    const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(manifest.exports["./error-capture"].import).toBe("./dist/error-capture.js");
    const source = readFileSync(new URL("../dist/error-capture.js", import.meta.url), "utf8");
    expect([...source.matchAll(/from "(.+?)"/gu)].map((match) => match[1])).toEqual([
      "./error-resend.js",
      "./version.js",
    ]);
    const resend = readFileSync(new URL("../dist/error-resend.js", import.meta.url), "utf8");
    expect(resend).not.toMatch(/from "/u);

    expect(manifest.exports["./mobile-error-capture"].import).toBe("./dist/mobile-error-capture.js");
    const mobile = readFileSync(new URL("../dist/mobile-error-capture.js", import.meta.url), "utf8");
    expect([...mobile.matchAll(/from "(.+?)"/gu)].map((match) => match[1])).toEqual([
      "./error-capture.js",
      "./error-resend.js",
    ]);
  });

  it("offers tracing on its own, and to servers only", () => {
    const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const entry = manifest.exports["./tracing"];
    // The first condition that a runtime knows counts, and a Worker's bundler also knows "browser".
    expect(Object.keys(entry)).toEqual(["types", "workerd", "browser", "react-native", "import", "default"]);
    expect(entry.workerd).toBe("./dist/tracing.js");
    expect([entry.browser, entry["react-native"]]).toEqual(["./dist/server-only.js", "./dist/server-only.js"]);

    const importsOf = (file: string) => {
      const source = readFileSync(new URL(`../dist/${file}`, import.meta.url), "utf8");
      return [...source.matchAll(/from "(.+?)"/gu)].map((match) => match[1]);
    };
    expect(importsOf("tracing.js")).toEqual(["node:async_hooks", "./tracing-client.js", "./tracing-express.js"]);
    expect(importsOf("tracing-client.js")).toEqual(["./secure-url.js", "./tracing-ids.js", "./tracing-sql.js"]);
    expect(["secure-url.js", "tracing-express.js", "tracing-ids.js", "tracing-sql.js"].flatMap(importsOf)).toEqual([]);
  });

  it("ships committed dist entrypoints for GitHub installs", () => {
    expect(existsSync(new URL("../dist/index.js", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../dist/browser.js", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../dist/browser-script.js", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../dist/index.d.ts", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../dist/browser.d.ts", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../dist/browser-script.d.ts", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../dist/testing.js", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../dist/testing.d.ts", import.meta.url))).toBe(true);
  });

  it("ships a hashed browser artifact with a matching minimal manifest", () => {
    const pkg = readJson("../package.json");
    const manifest = readJson("../dist/browser-manifest.json") as unknown as BrowserManifest;
    const artifact = readFileSync(new URL(`../dist/${manifest.file}`, import.meta.url));

    // The browser artifact is built by vite, so it must be an exact pin: a floating
    // range would let two builds of the same release emit different bytes.
    expect((pkg.devDependencies as Record<string, unknown>).vite).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Object.keys(manifest).sort()).toEqual(["bytes", "file", "gzipBytes", "sdkVersion", "sha256"]);
    expect(manifest.file).toBe(basename(manifest.file));
    expect(manifest.file).toMatch(/^browser-script-[A-Za-z0-9_-]+\.js$/);
    expect(manifest.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(manifest.bytes).toBe(artifact.byteLength);
    expect(manifest.gzipBytes).toBe(gzipSync(artifact, { mtime: 0 }).byteLength);
    expect(manifest.sha256).toBe(createHash("sha256").update(artifact).digest("hex"));
    expect(manifest.sdkVersion).toBe(pkg.version);
  });

  it("keeps the browser artifact self-contained and browser-only", () => {
    const manifest = readJson("../dist/browser-manifest.json") as unknown as BrowserManifest;
    const artifact = readFileSync(new URL(`../dist/${manifest.file}`, import.meta.url), "utf8");

    expect(artifact).not.toMatch(/(?:^|\n)\s*(?:import|export)\b/m);
    expect(artifact).not.toMatch(/\bimport\s*\(/);
    for (const marker of [
      "admin-accounting-evidence",
      "admin-auth-project-domain",
      "admin-campaign-email",
      "admin-client-setup",
      "admin-data-labels",
      "admin-email-relay",
      "admin-environment-policy",
      "admin-error-issues",
      "admin-event-types",
      "admin-impersonation",
      "admin-ingest-claims",
      "admin-machine-access",
      "admin-managed-audit",
      "admin-measurement-projects",
      "admin-notification-destinations",
      "admin-notification-webhooks",
      "admin-oauth-client-admissions",
      "admin-offboarding",
      "admin-predictions",
      "admin-privacy-erasures",
      "admin-retention",
      "admin-rls",
      "admin-sdk-usage",
      "admin-site-monitors",
      "admin-subject-exports",
      "admin-system",
      "admin-tenant-storage",
      "admin-uncertainty-models",
      "admin-users",
      "admin-workflow-timings",
      "analytics-reads",
      "backend-lifecycle",
      "ingest-operations",
      "mobile-adapter",
      "mobile-context",
      "mobile-queue",
      "public-reads",
      "reporting-catalogue",
      "reporting-state",
      "runtime-readiness",
      "schema-registry",
    ]) {
      expect(artifact).not.toContain(marker);
    }
  });

  it("executes the browser artifact without loading sibling modules", async () => {
    const manifest = readJson("../dist/browser-manifest.json") as unknown as BrowserManifest;
    const artifactURL = new URL(`../dist/${manifest.file}?execution-test`, import.meta.url);
    const scriptElement = {
      src: artifactURL.href,
      dataset: { siteUuid: "site-123", writeKey: "site_pk_test", baseUrl: "https://example.com" },
    };
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/config")) {
        return new Response(JSON.stringify({ identityMode: "cookieless", allowedOrigins: ["https://example.com"] }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ success: true }), { status: 202 });
    });
    const listeners = new Map<string, Array<() => void>>();
    const windowValue = {
      location: { href: "https://example.com/start", origin: "https://example.com", pathname: "/start" },
      history: { pushState: () => undefined, replaceState: () => undefined },
      addEventListener: (type: string, listener: () => void) => {
        listeners.set(type, [...(listeners.get(type) ?? []), listener]);
      },
      removeEventListener: () => undefined,
    };

    try {
      vi.stubGlobal("fetch", fetchMock);
      vi.stubGlobal("window", windowValue);
      vi.stubGlobal("document", {
        scripts: [scriptElement],
        currentScript: scriptElement,
        title: "Start",
        referrer: "",
      });
      vi.stubGlobal("navigator", {
        language: "en-US",
        userAgent: "",
        doNotTrack: "0",
        onLine: true,
      });

      await import(/* @vite-ignore */ artifactURL.href);
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(fetchMock.mock.calls[0][0]).toBe("https://example.com/api/v1/sites/site-123/config");
      expect(fetchMock.mock.calls[1][0]).toBe("https://example.com/api/v1/collect/events");
      expect(listeners.has("online")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not require GitHub install consumers to allow package build scripts", () => {
    const pkg = readJson("../package.json");
    const scripts = pkg.scripts as Record<string, string>;

    expect(scripts.prepare).toBeUndefined();
  });

  it("does not ship committed npm registry config with GitHub installs", () => {
    expect(existsSync(new URL("../.npmrc", import.meta.url))).toBe(false);
  });

  it("excludes test files from the emitted build", () => {
    const buildConfig = readJson("../tsconfig.build.json");
    expect(buildConfig.exclude).toContain("src/**/*.test.ts");
  });
});
