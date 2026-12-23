/** The most idempotency keys one lookup takes. */
export declare const MAX_IDEMPOTENCY_LOOKUP_KEYS = 500;
export declare function assertLookupKeys(sent: {
    keys: string[];
}): {
    keys: string[];
};
