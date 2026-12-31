import { describe, expect, it } from "vitest";
import {
  CurrentAppProfileClient,
  CurrentAppProfileError,
  createAppAccountEntry,
  openAppAccountSettings,
} from "./app-account.js";

it("issues an account entry for the exact issuer and refuses a different form action", async () => {
  const actionUrl = "https://auth.canvas.test/settings/entry";
  const applicationOrigin = "https://canvas.test";
  const ticket = "A".repeat(43);
  const options = { issuer: "https://auth.canvas.test/", applicationOrigin, accessToken: "test-token" };
  const entry = await createAppAccountEntry({
    ...options,
    fetch: async (input, init) => {
      const request = new Request(input, init);
      expect(request.method).toBe("POST");
      expect(request.url).toBe(`${actionUrl}/ticket`);
      expect(await request.json()).toEqual({ applicationOrigin });
      expect(request.headers.get("Authorization")).toBe("Bearer test-token");
      expect(request.redirect).toBe("manual");
      expect(request.cache).toBe("no-store");
      expect(request.credentials).toBe("omit");
      return Response.json({ actionUrl, ticket });
    },
  });
  expect(entry).toEqual({ actionUrl, ticket });
  await expect(
    createAppAccountEntry({
      ...options,
      fetch: async () => Response.json({ actionUrl: `${actionUrl}?ticket=${ticket}`, ticket }),
    }),
  ).rejects.toThrow("invalid app account entry response");
});

it("sends a return path on the app origin and refuses one that could leave it or carry a token", async () => {
  const actionUrl = "https://auth.canvas.test/settings/entry";
  const options = { issuer: "https://auth.canvas.test", applicationOrigin: "https://canvas.test", accessToken: "t" };
  const bodies: unknown[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(await new Request(input, init).json());
    return Response.json({ actionUrl, ticket: "A".repeat(43) });
  };
  await createAppAccountEntry({ ...options, returnPath: "/mine?view=all", fetch });
  expect(bodies).toEqual([{ applicationOrigin: "https://canvas.test", returnPath: "/mine?view=all" }]);
  for (const returnPath of ["//evil.test", "/a#owner", "mine", "/\\evil", `/${"a".repeat(512)}`]) {
    await expect(createAppAccountEntry({ ...options, returnPath, fetch })).rejects.toThrow(TypeError);
  }
  expect(bodies).toHaveLength(1);
});

it("opens settings in the same tab by posting the ticket in a hidden native form", async () => {
  const actionUrl = "https://auth.canvas.test/settings/entry";
  const ticket = "A".repeat(43);
  const created: Record<string, unknown>[] = [];
  let submitted: Record<string, unknown> | undefined;
  const page = {
    createElement: () => {
      const element: Record<string, unknown> = {
        children: [] as unknown[],
        append(child: unknown) {
          (element.children as unknown[]).push(child);
        },
        submit() {
          submitted = element;
        },
      };
      created.push(element);
      return element;
    },
    body: { append: () => undefined },
  } as unknown as Document;
  await openAppAccountSettings({
    issuer: "https://auth.canvas.test",
    applicationOrigin: "https://canvas.test",
    accessToken: "t",
    returnPath: "/mine",
    document: page,
    fetch: async () => Response.json({ actionUrl, ticket }),
  });
  expect(submitted).toMatchObject({ method: "post", action: actionUrl, target: "_self", hidden: true });
  expect(created[1]).toMatchObject({ type: "hidden", name: "ticket", value: ticket });
});

describe("current application profile", () => {
  it("uses only a fresh scoped bearer token for each typed profile and photo operation under the API path", async () => {
    const calls: Request[] = [];
    const profile = {
      fields: [
        {
          fieldKey: "display_name",
          value: "Canvas Member",
          present: true,
          initialized: true,
          required: false,
          editable: true,
          editableBy: "user",
        },
      ],
      address: { locality: "Cape Town", country: "ZA", formatted: "Cape Town\nZA" },
      phoneNumberVerified: false,
      managedPhoto: true,
    };
    const photo = new Blob([new Uint8Array([1, 2])], { type: "image/png" });
    let tokenNumber = 0;
    const client = new CurrentAppProfileClient({
      apiBaseUrl: "https://app.custd.test/custd-api/",
      accessToken: () => `test-token-${++tokenNumber}`,
      fetch: async (input, init) => {
        const request = new Request(input, init);
        calls.push(request);
        if (request.url.endsWith("/photo") && request.method === "GET") {
          return new Response(photo, { headers: { "Content-Type": "image/png" } });
        }
        return Response.json(profile);
      },
    });
    const update = {
      values: [{ fieldKey: "locale", value: "" }],
      address: { streetAddress: "1 Main Rd", locality: "Cape Town", country: "ZA" },
    };
    expect(await client.read()).toEqual(profile);
    expect(await client.update(update)).toEqual(profile);
    expect(new Uint8Array(await (await client.readPhoto()).arrayBuffer())).toEqual(new Uint8Array([1, 2]));
    expect(await client.uploadPhoto(photo)).toEqual(profile);
    expect(await client.removePhoto()).toEqual(profile);
    expect(calls.map((request) => [request.method, new URL(request.url).pathname])).toEqual([
      ["GET", "/custd-api/api/v1/app/profile"],
      ["PATCH", "/custd-api/api/v1/app/profile"],
      ["GET", "/custd-api/api/v1/app/profile/photo"],
      ["PUT", "/custd-api/api/v1/app/profile/photo"],
      ["DELETE", "/custd-api/api/v1/app/profile/photo"],
    ]);
    expect(calls.map((request) => request.headers.get("Authorization"))).toEqual([
      "Bearer test-token-1",
      "Bearer test-token-2",
      "Bearer test-token-3",
      "Bearer test-token-4",
      "Bearer test-token-5",
    ]);
    expect(calls.every((request) => request.credentials === "omit" && request.redirect === "manual")).toBe(true);
    expect(await calls[1]?.json()).toEqual(update);
    expect(await calls[3]?.blob()).toEqual(photo);
  });

  it("initializes by POST and preserves the server's winning value or explicit clear", async () => {
    const requests: Request[] = [];
    const cleared = {
      fieldKey: "picture_url",
      present: false,
      initialized: true,
      required: false,
      editableBy: "user",
      editable: true,
    };
    const initialized = { ...cleared, fieldKey: "display_name", present: true, value: "Saved name" };
    // A Custd that predates phone verification omits phoneNumberVerified; it reads as unverified.
    const client = new CurrentAppProfileClient({
      apiBaseUrl: "https://api.custd.test",
      accessToken: () => "test-token",
      fetch: async (input, init) => {
        requests.push(new Request(input, init));
        return Response.json({ fields: [initialized, cleared] });
      },
    });
    const name = { values: [{ fieldKey: "display_name", value: "Imported name" }] };
    const photo = new Blob([new Uint8Array([1, 2])], { type: "image/png" });

    const initializedProfile = await client.initialize(name);
    expect(initializedProfile.fields[0]).toEqual(initialized);
    expect(initializedProfile.phoneNumberVerified).toBe(false);
    expect((await client.initializePhoto(photo)).fields[1]).toEqual(cleared);
    expect(requests.map((req) => [req.method, new URL(req.url).pathname])).toEqual([
      ["POST", "/api/v1/app/profile"],
      ["POST", "/api/v1/app/profile/photo"],
    ]);
    expect(await requests[0]?.json()).toEqual(name);
    expect(await requests[1]?.blob()).toEqual(photo);
  });

  it("preserves status for rejected grants and refuses malformed successful profile bodies", async () => {
    const config = { apiBaseUrl: "https://api.custd.test", accessToken: () => "test-token" };
    const rejected = new CurrentAppProfileClient({
      ...config,
      fetch: async () => new Response("private details", { status: 403 }),
    });
    await expect(rejected.read()).rejects.toEqual(new CurrentAppProfileError(403));
    const malformed = new CurrentAppProfileClient({ ...config, fetch: async () => Response.json({ fields: [null] }) });
    await expect(malformed.read()).rejects.toThrow(TypeError);
  });

  it("manages self-service email and phone contact points over /api/v1/app/profile/contacts", async () => {
    const calls: [string, string][] = [];
    const emailPoint = {
      id: "email-1",
      email: "ada@example.com",
      isPrimary: true,
      verified: true,
      createdAt: "2026-11-20T06:00:00Z",
      updatedAt: "2026-11-20T06:00:00Z",
    };
    const phonePoint = {
      id: "phone-1",
      e164: "+27821234567",
      epp: "+27.821234567",
      international: "+27 82 123 4567",
      national: "082 123 4567",
      numberType: "mobile",
      isPrimary: true,
      verified: false,
      createdAt: "2026-11-20T06:00:00Z",
      updatedAt: "2026-11-20T06:00:00Z",
    };
    const client = new CurrentAppProfileClient({
      apiBaseUrl: "https://api.custd.test",
      accessToken: () => "app-token",
      fetch: async (input, init) => {
        const req = new Request(input, init);
        const pathname = new URL(req.url).pathname;
        calls.push([req.method, pathname]);
        if (pathname === "/api/v1/app/profile/contacts" || req.method === "DELETE") {
          return Response.json({ emails: [emailPoint], phones: null, defaultPhoneRegion: "ZA" });
        }
        if (pathname.endsWith("/verify")) {
          return Response.json({
            contactKind: pathname.includes("/phones/") ? "phone" : "email",
            linkId: "link-1",
            destination: "masked",
            expiresAt: "2026-11-20T06:15:00Z",
            lastSentAt: "2026-11-20T06:00:00Z",
          });
        }
        return Response.json(pathname.includes("/phones") ? phonePoint : emailPoint);
      },
    });

    const list = await client.listContacts();
    expect(list.defaultPhoneRegion).toBe("ZA");
    expect(list.emails).toEqual([emailPoint]);
    expect(list.phones).toEqual([]);
    expect((await client.addEmail({ email: "ada@example.com" })).email).toBe("ada@example.com");
    expect((await client.promoteEmail("email-1")).isPrimary).toBe(true);
    expect((await client.startEmailVerification("email-1")).contactKind).toBe("email");
    expect((await client.confirmEmailVerification("email-1", { code: "123456" })).verified).toBe(true);
    expect((await client.removeEmail("email-1")).emails).toHaveLength(1);
    expect((await client.addPhone({ phone: "082 123 4567", region: "ZA" })).epp).toBe("+27.821234567");
    expect((await client.promotePhone("phone-1")).e164).toBe("+27821234567");
    expect((await client.startPhoneVerification("phone-1")).contactKind).toBe("phone");
    expect((await client.confirmPhoneVerification("phone-1", { code: "654321" })).e164).toBe("+27821234567");
    expect((await client.removePhone("phone-1")).phones).toEqual([]);
    expect(calls).toEqual([
      ["GET", "/api/v1/app/profile/contacts"],
      ["POST", "/api/v1/app/profile/contacts/emails"],
      ["POST", "/api/v1/app/profile/contacts/emails/email-1/primary"],
      ["POST", "/api/v1/app/profile/contacts/emails/email-1/verify"],
      ["POST", "/api/v1/app/profile/contacts/emails/email-1/verify/confirm"],
      ["DELETE", "/api/v1/app/profile/contacts/emails/email-1"],
      ["POST", "/api/v1/app/profile/contacts/phones"],
      ["POST", "/api/v1/app/profile/contacts/phones/phone-1/primary"],
      ["POST", "/api/v1/app/profile/contacts/phones/phone-1/verify"],
      ["POST", "/api/v1/app/profile/contacts/phones/phone-1/verify/confirm"],
      ["DELETE", "/api/v1/app/profile/contacts/phones/phone-1"],
    ]);
  });

  it("decodes RFC 9457 error details for contact verification, rate limits, write pause, and field errors without echoing submitted codes", async () => {
    const config = { apiBaseUrl: "https://api.custd.test", accessToken: () => "app-token" };
    const problemResponse = (status: number, body: Record<string, unknown>) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/problem+json" },
      });

    const expiredClient = new CurrentAppProfileClient({
      ...config,
      fetch: async () =>
        problemResponse(410, {
          type: "https://custd.dev/problems/gone",
          title: "Gone",
          status: 410,
          code: "contact_verification_expired",
          detail: "Verification code has expired.",
        }),
    });
    const expiredErr = await expiredClient.confirmEmailVerification("email-1", { code: "998877" }).catch((e) => e);
    expect(expiredErr).toBeInstanceOf(CurrentAppProfileError);
    expect(expiredErr).toMatchObject({
      status: 410,
      code: "contact_verification_expired",
      detail: "Verification code has expired.",
    });
    expect(expiredErr.fields).toBeUndefined();
    expect(expiredErr.retryAt).toBeUndefined();
    expect(String(expiredErr.message)).not.toContain("998877");

    const attemptsExceededClient = new CurrentAppProfileClient({
      ...config,
      fetch: async () =>
        problemResponse(410, {
          type: "https://custd.dev/problems/gone",
          title: "Gone",
          status: 410,
          code: "contact_verification_attempts_exceeded",
          detail: "Verification code expired after too many failed attempts.",
        }),
    });
    const attemptsErr = await attemptsExceededClient
      .confirmPhoneVerification("phone-1", { code: "112233" })
      .catch((e) => e);
    expect(attemptsErr).toBeInstanceOf(CurrentAppProfileError);
    expect(attemptsErr).toMatchObject({
      status: 410,
      code: "contact_verification_attempts_exceeded",
      detail: "Verification code expired after too many failed attempts.",
    });
    expect(String(attemptsErr.message)).not.toContain("112233");

    const rateLimitedClient = new CurrentAppProfileClient({
      ...config,
      fetch: async () =>
        problemResponse(429, {
          type: "https://custd.dev/problems/rate-limited",
          title: "Too Many Requests",
          status: 429,
          code: "contact_verification_rate_limited",
          detail: "Please wait before requesting another verification code.",
          retryAt: "2026-12-31T16:25:00Z",
        }),
    });
    const rateErr = await rateLimitedClient.startPhoneVerification("phone-1").catch((e) => e);
    expect(rateErr).toBeInstanceOf(CurrentAppProfileError);
    expect(rateErr).toMatchObject({
      status: 429,
      code: "contact_verification_rate_limited",
      detail: "Please wait before requesting another verification code.",
      retryAt: "2026-12-31T16:25:00Z",
    });

    const writePauseClient = new CurrentAppProfileClient({
      ...config,
      fetch: async () =>
        problemResponse(503, {
          type: "unavailable",
          title: "Service Unavailable",
          status: 503,
          code: "identity_write_pause",
          detail: "Identity writes are temporarily paused; try again shortly",
        }),
    });
    const pauseErr = await writePauseClient.addEmail({ email: "ada@example.com" }).catch((e) => e);
    expect(pauseErr).toBeInstanceOf(CurrentAppProfileError);
    expect(pauseErr).toMatchObject({
      status: 503,
      code: "identity_write_pause",
      detail: "Identity writes are temporarily paused; try again shortly",
    });

    const unavailableClient = new CurrentAppProfileClient({
      ...config,
      fetch: async () =>
        problemResponse(503, {
          type: "unavailable",
          title: "Service Unavailable",
          status: 503,
          code: "contact_verification_unavailable",
          detail: "Verification delivery is temporarily unavailable.",
        }),
    });
    const unavailableErr = await unavailableClient.startEmailVerification("email-1").catch((e) => e);
    expect(unavailableErr).toBeInstanceOf(CurrentAppProfileError);
    expect(unavailableErr).toMatchObject({
      status: 503,
      code: "contact_verification_unavailable",
      detail: "Verification delivery is temporarily unavailable.",
    });

    const fieldErrorClient = new CurrentAppProfileClient({
      ...config,
      fetch: async () =>
        problemResponse(400, {
          type: "https://custd.dev/problems/invalid",
          title: "Bad Request",
          status: 400,
          code: "invalid_request",
          detail: "One or more contact fields are invalid.",
          fields: {
            phone: "must be a valid phone number",
            region: "must be an ISO 3166-1 alpha-2 code",
            ignoredNonString: 42,
          },
        }),
    });
    const fieldErr = await fieldErrorClient.addPhone({ phone: "abc", region: "ZZZ" }).catch((e) => e);
    expect(fieldErr).toBeInstanceOf(CurrentAppProfileError);
    expect(fieldErr).toMatchObject({
      status: 400,
      code: "invalid_request",
      detail: "One or more contact fields are invalid.",
      fields: {
        phone: "must be a valid phone number",
        region: "must be an ISO 3166-1 alpha-2 code",
      },
    });

    for (const badBody of ["<html>502 Bad Gateway</html>", "", "null", "[]", '"secret"']) {
      const nonJsonClient = new CurrentAppProfileClient({
        ...config,
        fetch: async () => new Response(badBody, { status: 502 }),
      });
      const nonJsonErr = await nonJsonClient.listContacts().catch((e) => e);
      expect(nonJsonErr).toBeInstanceOf(CurrentAppProfileError);
      expect(nonJsonErr).toEqual(new CurrentAppProfileError(502));
      expect(nonJsonErr.code).toBeUndefined();
      expect(nonJsonErr.detail).toBeUndefined();
      expect(nonJsonErr.fields).toBeUndefined();
      expect(nonJsonErr.retryAt).toBeUndefined();
    }
  });
});
