/** The most idempotency keys one lookup takes. */
export const MAX_IDEMPOTENCY_LOOKUP_KEYS = 500;

export function assertLookupKeys(sent: { keys: string[] }): { keys: string[] } {
  if (sent.keys.length > MAX_IDEMPOTENCY_LOOKUP_KEYS) {
    throw new Error(`custd: lookupIdempotencyKeys accepts at most ${MAX_IDEMPOTENCY_LOOKUP_KEYS} keys per call`);
  }
  return sent;
}
