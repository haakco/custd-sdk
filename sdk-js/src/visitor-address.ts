import { createPublicKey, verify } from "node:crypto";
import { BlockList, isIP } from "node:net";

/** Header carrying the visitor's address, signed by Custd, on each request it passes to a hosted app. */
export const CUSTD_VISITOR_ADDRESS_HEADER = "X-Custd-Visitor-Address";
/** Environment value a hosted app checks the signed address with. */
export const CUSTD_VISITOR_PUBLIC_KEY_ENV = "CUSTD_VISITOR_PUBLIC_KEY";
/** Environment value listing the platform's proxies, for {@link custdForwardedVisitorAddress}. */
export const CUSTD_TRUSTED_PROXY_CIDRS_ENV = "CUSTD_TRUSTED_PROXY_CIDRS";

const DEFAULT_TOLERANCE_SECONDS = 300;
const SIGNATURE_CONTEXT = "custd-visitor-address-v1";
const HEADER_PATTERN = /^t=(\d{1,15}),ip=([0-9a-fA-F:.]{2,45}),v1=([0-9a-f]{128})$/;
const PUBLIC_KEY_PATTERN = /^[A-Za-z0-9+/]{43}=$/;

/** The signed visitor address of one request to a hosted app. */
export type CustdVisitorAddressInput = {
  /** The app's `CUSTD_VISITOR_PUBLIC_KEY`. */
  publicKey: string | undefined;
  /** The app's `CUSTD_ENVIRONMENT_ID`. */
  environmentId: string | undefined;
  /** The `X-Custd-Visitor-Address` header exactly as received. */
  header: unknown;
  /** How far the signed time may be from now, either way. Default 300 seconds. */
  toleranceSeconds?: number;
  /** Current Unix time in seconds. For tests. */
  nowUnix?: number;
};

/**
 * The visitor's address when Custd signed it for this environment recently. Null for anything else,
 * including a missing or malformed value; never throws.
 */
export function verifyCustdVisitorAddress(input: CustdVisitorAddressInput): string | null {
  const { publicKey, environmentId, header } = input;
  const { toleranceSeconds = DEFAULT_TOLERANCE_SECONDS, nowUnix = Math.floor(Date.now() / 1000) } = input;
  const match = typeof header === "string" ? HEADER_PATTERN.exec(header) : null;
  if (match === null || !environmentId || !PUBLIC_KEY_PATTERN.test(publicKey ?? "")) return null;
  const [, signedAt, address, signature] = match;
  if (!(Math.abs(nowUnix - Number(signedAt)) <= toleranceSeconds)) return null;
  const x = (publicKey as string).replace(/\+/g, "-").replace(/\//g, "_").replace("=", "");
  const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
  const message = new TextEncoder().encode([SIGNATURE_CONTEXT, environmentId, signedAt, address].join("\n"));
  return verify(null, message, key, fromHex(signature)) ? address : null;
}

function fromHex(hex: string): Uint8Array {
  return Uint8Array.from({ length: hex.length / 2 }, (_, index) =>
    Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16),
  );
}

function addressFamily(address: string): "ipv4" | "ipv6" | null {
  if (address.includes("%")) return null;
  const version = isIP(address);
  if (version === 0) return null;
  return version === 4 ? "ipv4" : "ipv6";
}

function proxyRanges(list: string): BlockList | null {
  const ranges = new BlockList();
  for (const entry of list.split(",").map((part) => part.trim())) {
    if (entry === "") continue;
    const [network, prefix, ...rest] = entry.split("/");
    const family = addressFamily(network);
    if (family === null || rest.length > 0) return null;
    const widest = family === "ipv4" ? 32 : 128;
    const bits = prefix === undefined ? widest : Number(prefix);
    if ((prefix !== undefined && !/^\d{1,3}$/.test(prefix)) || bits > widest) return null;
    ranges.addSubnet(network, bits, family);
  }
  return ranges;
}

/**
 * The visitor's address from `X-Forwarded-For`: the last entry that is not one of the platform's
 * proxies (`CUSTD_TRUSTED_PROXY_CIDRS`: comma-separated ranges or addresses). Entries before it are
 * the caller's own claim and are ignored. Null when there is no such entry, or when an entry or a
 * range cannot be read.
 */
export function custdForwardedVisitorAddress(
  forwardedFor: string | null | undefined,
  trustedProxyCidrs: string | undefined,
): string | null {
  const trusted = proxyRanges(trustedProxyCidrs ?? "");
  if (trusted === null) return null;
  for (const entry of (forwardedFor ?? "").split(",").reverse()) {
    const address = entry.trim();
    const family = addressFamily(address);
    if (family === null) return null;
    if (!trusted.check(address, family)) return address;
  }
  return null;
}
