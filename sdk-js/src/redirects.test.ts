import { createServer } from "node:http";
import { expect, it, vi } from "vitest";
import { CurrentAppProfileClient, createAppAccountEntry } from "./app-account.js";
import { ErrorCaptureClient } from "./error-capture.js";
import { MobileErrorCaptureClient } from "./mobile-error-capture.js";

// Workers refuse `redirect: "error"`, so these senders use "manual": a redirect must still be a failure, and nothing,
// least of all the credential, may go where it points.

it("never follows a redirect with a credential, and never counts it as delivered", async () => {
  const paths: Array<string | undefined> = [];
  const server = createServer((request, response) => {
    paths.push(request.url);
    response.writeHead(307, { Location: "/elsewhere" });
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${typeof address === "object" ? address?.port : ""}`;
  // Account calls need HTTPS, so only their origin is replaced.
  const local = vi.fn<typeof fetch>((url, init) => fetch(`${baseUrl}${new URL(String(url)).pathname}`, init));
  try {
    const errors = new ErrorCaptureClient({ baseUrl, writeKey: `site_pk_${"a".repeat(43)}`, environment: "test" });
    expect(await errors.captureException({ error: new Error("x") })).toEqual({ outcome: "rejected", status: 307 });

    const mobile = new MobileErrorCaptureClient({ baseUrl, mobileKey: `site_mk_${"a".repeat(43)}` });
    const report = await mobile.capture({
      eventId: "a".repeat(32),
      platform: "react-native",
      exceptionType: "Error",
      mode: "handled",
      environment: "test",
      release: "1.0.0",
      frames: [{ filename: "App.tsx", lineno: 1 }],
    });
    expect(report).toEqual({ status: "failed", httpStatus: 307 });

    const profile = new CurrentAppProfileClient({
      apiBaseUrl: "https://api.example.test",
      accessToken: () => "token",
      fetch: local,
    });
    await expect(profile.readPhoto()).rejects.toMatchObject({ name: "CurrentAppProfileError", status: 307 });
    const entry = createAppAccountEntry({
      issuer: "https://auth.example.test",
      applicationOrigin: "https://app.example.test",
      accessToken: "token",
      fetch: local,
    });
    await expect(entry).rejects.toMatchObject({ name: "AppAccountEntryError", status: 307 });
    expect(paths).toHaveLength(4);
    expect(paths).not.toContain("/elsewhere");
  } finally {
    server.close();
  }
});
