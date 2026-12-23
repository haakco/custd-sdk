/** Joining the shared pool needs the terms the company accepted; leaving it sends none. */
export function assertSearchPoolTerms(sent: { joined: boolean; termsVersion?: string }): {
  joined: boolean;
  termsVersion?: string;
} {
  if (!sent.joined) return { joined: false };
  if (typeof sent.termsVersion !== "string" || sent.termsVersion.trim() === "") {
    throw new Error("custd: joining the shared search pool needs the accepted termsVersion");
  }
  return sent;
}
