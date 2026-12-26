/** A refusal the fake answers with as an RFC 9457 problem. */
export declare class FakeCustdProblem extends Error {
    readonly status: number;
    readonly code: string;
    constructor(status: number, code: string);
}
