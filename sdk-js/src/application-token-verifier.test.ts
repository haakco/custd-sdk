import { generateKeyPairSync, sign as signBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ApplicationTokenKeysUnavailableError,
  ApplicationTokenRefusedError,
  ApplicationTokenVerifier,
  applicationAudienceGroup,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from "./application-token-verifier.js";

type VerifierFixture = {
  issuer: string;
  environmentId: string;
  audience: string;
  longAudience: string;
  longAudienceGroup: string;
  nowUnix: number;
  leewaySeconds: number;
  jwks: { keys: Array<Record<string, unknown>> };
  cases: Record<
    string,
    {
      audience: string;
      token: string;
      expectValid: boolean;
      expectedRefusal?: string;
      expectedPrincipal?: {
        subject: string;
        environmentId: string;
        organisationId: string;
        role: string;
        roles: string[];
        permissions: string[];
        acr: string;
        authTimeUnix: number;
        amr: string[];
        groups: string[];
        expiresAtUnix: number;
      };
    }
  >;
};

const fixture: VerifierFixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/application-token-verifier.json", import.meta.url), "utf8"),
);

function b64url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function bytesToB64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

describe("ApplicationTokenVerifier contract fixtures", () => {
  it("matches Go exact long-audience SHA-256 group derivation", () => {
    expect(applicationAudienceGroup(fixture.environmentId, fixture.longAudience)).toBe(fixture.longAudienceGroup);
  });

  for (const [name, tc] of Object.entries(fixture.cases)) {
    it(`evaluates fixture case: ${name}`, async () => {
      let jwksReads = 0;
      const verifier = new ApplicationTokenVerifier({
        issuer: fixture.issuer,
        audience: tc.audience,
        environmentId: fixture.environmentId,
        leewaySeconds: fixture.leewaySeconds,
        now: () => fixture.nowUnix * 1000,
        fetch: async () => {
          jwksReads += 1;
          return new Response(JSON.stringify(fixture.jwks), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        },
      });

      if (tc.expectValid) {
        const principal = await verifier.verify(tc.token);
        const want = tc.expectedPrincipal;
        if (!want) throw new Error(`missing expectedPrincipal for ${name}`);
        expect(principal.subject).toBe(want.subject);
        expect(principal.environmentId).toBe(want.environmentId);
        expect(principal.organisationId).toBe(want.organisationId);
        expect(principal.role).toBe(want.role);
        expect(principal.roles).toEqual(want.roles);
        expect(principal.permissions).toEqual(want.permissions);
        expect(principal.acr).toBe(want.acr);
        expect(principal.authTime?.getTime()).toBe(want.authTimeUnix * 1000);
        expect(principal.amr).toEqual(want.amr);
        expect(principal.groups).toEqual(want.groups);
        expect(principal.expiresAt.getTime()).toBe(want.expiresAtUnix * 1000);
        expect(hasPermission(principal, "records.read")).toBe(true);
        expect(hasPermission(principal, "missing")).toBe(false);
        expect(hasAnyPermission(principal, "missing", "records.write")).toBe(true);
        expect(hasAllPermissions(principal, "records.read", "records.write")).toBe(true);
        expect(hasAllPermissions(principal, "records.read", "missing")).toBe(false);
        expect(jwksReads).toBe(1);
      } else {
        await expect(verifier.verify(tc.token)).rejects.toThrow(ApplicationTokenRefusedError);
        try {
          await verifier.verify(tc.token);
        } catch (err) {
          expect(err).toBeInstanceOf(ApplicationTokenRefusedError);
          if (tc.expectedRefusal) {
            expect((err as ApplicationTokenRefusedError).reason).toBe(tc.expectedRefusal);
          }
        }
      }
    });
  }
});

describe("ApplicationTokenVerifier key rotation, cooldown, and middleware", () => {
  it("picks up rotated keys and enforces unknown-kid refetch cooldown", async () => {
    const key1 = generateKeyPairSync("rsa", { modulusLength: 2048, publicExponent: 0x10001 });
    const key2 = generateKeyPairSync("rsa", { modulusLength: 2048, publicExponent: 0x10001 });
    const exportJwk = (kid: string, pub: typeof key1.publicKey) => {
      const raw = pub.export({ format: "jwk" });
      return { kty: raw.kty, kid, use: "sig", alg: "RS256", n: raw.n, e: raw.e };
    };

    let activeJwks = { keys: [exportJwk("key-1", key1.publicKey)] };
    let reads = 0;
    let nowMs = 1_797_600_000_000;

    const signWith = (kid: string, priv: typeof key1.privateKey) => {
      const nowSec = Math.floor(nowMs / 1000);
      const header = { alg: "RS256", kid, typ: "JWT" };
      const claims = {
        iss: fixture.issuer,
        sub: "person-1",
        aud: [fixture.audience],
        exp: nowSec + 270,
        nbf: nowSec,
        ext: {
          environment_id: fixture.environmentId,
          organisation_id: "org-1",
          principal_kind: "application",
          application_principal_id: "person-1",
          application_role: "member",
          groups: [applicationAudienceGroup(fixture.environmentId, fixture.audience)],
          token_purpose: "application_access",
        },
      };
      const input = `${b64url(header)}.${b64url(claims)}`;
      const sig = signBytes("RSA-SHA256", new TextEncoder().encode(input), priv);
      return `${input}.${bytesToB64url(sig)}`;
    };

    const verifier = new ApplicationTokenVerifier({
      issuer: fixture.issuer,
      audience: fixture.audience,
      environmentId: fixture.environmentId,
      now: () => nowMs,
      fetch: async () => {
        reads += 1;
        return new Response(JSON.stringify(activeJwks), { status: 200 });
      },
    });

    await expect(verifier.verify(signWith("key-1", key1.privateKey))).resolves.toMatchObject({ subject: "person-1" });
    expect(reads).toBe(1);

    // Rotate key and advance past 3s refetch cooldown.
    activeJwks = { keys: [exportJwk("key-2", key2.publicKey)] };
    nowMs += 5000;
    await expect(verifier.verify(signWith("key-2", key2.privateKey))).resolves.toMatchObject({ subject: "person-1" });
    expect(reads).toBe(2);

    // Unknown kid inside the 3s cooldown does not hit JWKS again.
    await expect(verifier.verify(signWith("junk-kid", key2.privateKey))).rejects.toThrow(ApplicationTokenRefusedError);
    expect(reads).toBe(2);
  });

  it("middleware sets principal on 200, answers 401 on refusal, and 503 when JWKS is unavailable", async () => {
    const validVerifier = new ApplicationTokenVerifier({
      issuer: fixture.issuer,
      audience: fixture.audience,
      environmentId: fixture.environmentId,
      now: () => fixture.nowUnix * 1000,
      fetch: async () => new Response(JSON.stringify(fixture.jwks), { status: 200 }),
    });
    const mw = validVerifier.middleware();

    const reqOk: import("./application-token-verifier.js").ApplicationTokenMiddlewareRequest = {
      headers: { authorization: `Bearer ${fixture.cases.valid.token}` },
    };
    let nextCalled = false;
    await mw(reqOk, {}, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);
    expect(reqOk.custdPrincipal?.subject).toBe(fixture.cases.valid.expectedPrincipal?.subject);

    const headers401: Record<string, string> = {};
    const res401 = {
      statusCode: 0,
      setHeader: (k: string, v: string) => {
        headers401[k] = v;
      },
      end: () => {},
    };
    await mw({ headers: {} }, res401, () => {
      throw new Error("next should not be called");
    });
    expect(res401.statusCode).toBe(401);
    expect(headers401["WWW-Authenticate"]).toContain("invalid_token");

    const downVerifier = new ApplicationTokenVerifier({
      issuer: fixture.issuer,
      audience: fixture.audience,
      environmentId: fixture.environmentId,
      now: () => fixture.nowUnix * 1000,
      fetch: async () => new Response("down", { status: 503 }),
    });
    await expect(downVerifier.verify(fixture.cases.valid.token)).rejects.toThrow(ApplicationTokenKeysUnavailableError);
    const res503 = { statusCode: 0, end: () => {} };
    await downVerifier.middleware()(
      { headers: { authorization: `Bearer ${fixture.cases.valid.token}` } },
      res503,
      () => {
        throw new Error("next should not be called");
      },
    );
    expect(res503.statusCode).toBe(503);
  });

  it("coalesces concurrent cold-start verify calls onto the in-flight JWKS fetch", async () => {
    let jwksReads = 0;
    let releaseFetch!: () => void;
    const fetchGate = new Promise<void>((resolve) => {
      releaseFetch = resolve;
    });
    const verifier = new ApplicationTokenVerifier({
      issuer: fixture.issuer,
      audience: fixture.audience,
      environmentId: fixture.environmentId,
      leewaySeconds: fixture.leewaySeconds,
      now: () => fixture.nowUnix * 1000,
      fetch: async () => {
        jwksReads += 1;
        await fetchGate;
        return new Response(JSON.stringify(fixture.jwks), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });

    const first = verifier.verify(fixture.cases.valid.token);
    const second = verifier.verify(fixture.cases.valid.token);
    releaseFetch();

    const [p1, p2] = await Promise.all([first, second]);
    expect(p1.subject).toBe(fixture.cases.valid.expectedPrincipal?.subject);
    expect(p2.subject).toBe(fixture.cases.valid.expectedPrincipal?.subject);
    expect(jwksReads).toBe(1);
  });
});
