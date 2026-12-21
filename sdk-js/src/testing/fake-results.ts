/** A refusal the fake answers with as an RFC 9457 problem. */
export class FakeCustdProblem extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
    this.name = "FakeCustdProblem";
  }
}
