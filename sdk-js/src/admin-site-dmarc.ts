/** Message counts. One passed when DKIM or SPF aligned. */
export type DMARCTotals = { messages: number; passed: number; quarantined: number; rejected: number };
