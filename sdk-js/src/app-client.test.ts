import { describe, expect, it } from "vitest";
import { CustdClient } from "./index.js";

describe("CustdClient.fromEnvironment and AppClient", () => {
  it("lists every missing required environment variable name", () => {
    let errorMessage = "";
    try {
      CustdClient.fromEnvironment({});
    } catch (err) {
      errorMessage = (err as Error).message;
    }
    for (const name of [
      "CUSTD_API_URL",
      "CUSTD_TOKEN_URL",
      "CUSTD_API_AUDIENCE",
      "CUSTD_APP_CLIENT_ID",
      "CUSTD_APP_CLIENT_SECRET",
      "CUSTD_ENVIRONMENT_ID",
    ]) {
      expect(errorMessage).toContain(name);
    }
  });

  it("constructs client.app facade and verifier from environment variables", () => {
    const client = CustdClient.fromEnvironment({
      CUSTD_API_URL: "https://api.custd.test",
      CUSTD_TOKEN_URL: "https://login.custd.test/oauth2/token",
      CUSTD_API_AUDIENCE: "custd-api",
      CUSTD_APP_CLIENT_ID: "app-client-1",
      CUSTD_APP_CLIENT_SECRET: "app-secret-1",
      CUSTD_ENVIRONMENT_ID: "01a104c3-fd1a-7f1e-8cf4-442b200c62dc",
      CUSTD_ISSUER: "https://login.custd.test",
      CUSTD_APPLICATION_AUDIENCE: "meridian-api",
      CUSTD_APPLICATION_NATIVE_AUDIENCE: "meridian-native",
      CUSTD_ERROR_WRITE_KEY: "err_write_1",
    });

    expect(client.app.environmentId).toBe("01a104c3-fd1a-7f1e-8cf4-442b200c62dc");
    expect(client.app.issuer).toBe("https://login.custd.test");
    expect(client.app.applicationAudience).toBe("meridian-api");
    expect(client.app.applicationNativeAudience).toBe("meridian-native");
    expect(client.app.errorWriteKey).toBe("err_write_1");
    expect(client.app.files).toBe(client.files);
    expect(client.app.notifications).toBe(client.appNotifications);
    expect(client.app.realtime).toBeDefined();
    expect(client.app.processing).toBeDefined();
    expect(client.app.audit).toBeDefined();
    expect(client.app.usage).toBeDefined();
    expect(client.app.authority).toBeDefined();
    expect(() => client.app.verifier()).not.toThrow();
    expect(() => client.app.nativeVerifier()).not.toThrow();
  });

  it("checkApplicationAuthority uses only the application token, parses HTTP-200 denial, and rejects malformed success", async () => {
    const calls: Array<{ url: string; auth: string | null; body: string }> = [];
    const client = new CustdClient({
      baseUrl: "https://api.custd.test",
      oauth: {
        clientId: "machine-client",
        clientSecret: "machine-secret",
        tokenUrl: "https://login.custd.test/oauth/token",
      },
      fetch: async (input, init) => {
        const req = new Request(input, init);
        const body = await req.text();
        calls.push({ url: req.url, auth: req.headers.get("authorization"), body });
        return new Response(JSON.stringify({ authorized: false, reason: "authority_withdrawn" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });

    const decision = await client.checkApplicationAuthority({ accessToken: "application-token" });
    expect(decision).toEqual({ authorized: false, reason: "authority_withdrawn" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.custd.test/oauth/authority-check");
    expect(calls[0].auth).toBe("Bearer application-token");
    expect(JSON.parse(calls[0].body)).toEqual({ accessToken: "application-token" });

    await expect(client.checkApplicationAuthority({ accessToken: "   " })).rejects.toThrow("required");

    const badClient = new CustdClient({
      baseUrl: "https://api.custd.test",
      getToken: () => "unused",
      fetch: async () => new Response(JSON.stringify({ reason: "authorized" }), { status: 200 }),
    });
    await expect(badClient.checkApplicationAuthority({ accessToken: "tok" })).rejects.toThrow("authorized and reason");
  });
});
