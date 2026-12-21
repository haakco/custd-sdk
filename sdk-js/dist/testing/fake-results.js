/** A refusal the fake answers with as an RFC 9457 problem. */
export class FakeCustdProblem extends Error {
    constructor(status, code) {
        super(code);
        this.status = status;
        this.code = code;
        this.name = "FakeCustdProblem";
    }
}
