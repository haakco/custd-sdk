import type { IncomingHttpHeaders } from "node:http";
import {
  CUSTD_TRUSTED_PROXY_CIDRS_ENV,
  CUSTD_VISITOR_ADDRESS_HEADER,
  CUSTD_VISITOR_PUBLIC_KEY_ENV,
  custdForwardedVisitorAddress,
  verifyCustdVisitorAddress,
} from "@haakco/custd-sdk";

/**
 * Who Custd says is calling, read the two ways a hosted app can. A null way could not tell. Use the
 * address for rate limits and abuse controls, never one the caller can choose.
 */
export function visitorOf(headers: IncomingHttpHeaders) {
  // The signed header: Custd signs the address, and the app holds only the public key.
  const signed = verifyCustdVisitorAddress({
    publicKey: process.env[CUSTD_VISITOR_PUBLIC_KEY_ENV],
    environmentId: process.env.CUSTD_ENVIRONMENT_ID,
    header: headers[CUSTD_VISITOR_ADDRESS_HEADER.toLowerCase()]?.toString(),
  });
  // The forwarded chain: read from the right, past Custd's proxies.
  const forwarded = custdForwardedVisitorAddress(
    headers["x-forwarded-for"]?.toString(),
    process.env[CUSTD_TRUSTED_PROXY_CIDRS_ENV],
  );
  return { address: signed ?? forwarded, signed, forwarded };
}
