import { createHmac } from "node:crypto";
import { verifyCustdSignature } from "./custd-signature.js";
import type { ReviewDecision } from "./reviews.js";

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_OUTPUT_BYTES = 64 * 1024;
const MAX_POSITION_BYTES = 4 * 1024;
const MAX_ANSWER_BYTES = 96 * 1024;
const MAX_AFTER_SECONDS = 24 * 60 * 60;

/** One step of a run that Custd asks your app to do. */
export type WorkflowStepCall = {
  /** The same for every attempt at this step. */
  repeatKey: string;
  attempt: number;
  /** The steps the answer may name as `next`. `end` finishes the run. */
  nextSteps: string[];
  runUuid: string;
  workflowKey: string;
  workflowVersion: number;
  stepKey: string;
  /** Your id for what the run is about, when the run was started with one. */
  reference?: string;
  /** What the run was started with. */
  input: unknown;
  /** The output of the last finished call. */
  previousOutput?: unknown;
  /** What this step last asked to be repeated with. */
  position?: unknown;
};

/** Tells your app about a decision on one of its reviews. */
export type ReviewDecisionCall = {
  /** The same for every attempt to tell you about this decision. */
  repeatKey: string;
  attempt: number;
  environmentUuid: string;
  typeKey: string;
  fingerprint: string;
  /** What the decision was given on. Absent once that review is erased. */
  reference?: string;
  /** True when it counts for everything with this type and fingerprint, whatever the reference. */
  coversMatching: boolean;
  /** Ignore one whose `number` is lower than what you already have for this review. */
  decision: Omit<ReviewDecision, "webhook">;
};

/** How far a step got. Leave `total` out while you do not know it. */
export type WorkflowProgress = { done: number; total?: number; message?: string };

/** Asks for the same step again, for work done in batches or a result that is not ready. */
export type WorkflowStepRepeat = {
  /** Any JSON up to 4 KB. The next call receives it. Without one, the position before it stays. */
  position?: unknown;
  /** Wait this long first, at most a day. */
  afterSeconds?: number;
};

/** Says that a step is done, or with `repeat` that it must run again. `{}` finishes a step that has one next step. */
export type WorkflowStepAnswer = {
  /** Any JSON up to 64 KB. The next step receives it as `previousOutput`. */
  output?: unknown;
  /** One of the `nextSteps` of the call. Required when there are several. */
  next?: string;
  progress?: WorkflowProgress;
  /** Asks for this step again. Leave `output` and `next` out with it. */
  repeat?: WorkflowStepRepeat;
};

/**
 * Throw this from a step to stop the run at once. Custd shows the reason, at most 500 characters, on the run, which then
 * needs attention. After any other error Custd tries the step again.
 */
export class WorkflowRefusal extends Error {
  override readonly name = "WorkflowRefusal";

  constructor(readonly reason: string) {
    super(reason);
  }
}

/**
 * Remembers what a finished step answered, so a call that Custd repeats does no work twice. Keep it in your app's
 * database, in one table with the repeat key as its primary key. A result is needed until its run is finished.
 */
export interface WorkflowResultStore {
  /** The saved answer, or null when there is none. */
  find(repeatKey: string): Promise<string | null>;
  /** Keeps the answer, which is JSON text. When the key already has one, keeps the first and does not throw. */
  save(repeatKey: string, answer: string): Promise<void>;
}

/**
 * For tests only: it forgets every result when the process stops, and other servers of your app cannot see it.
 */
export class MemoryWorkflowResultStore implements WorkflowResultStore {
  private readonly answers = new Map<string, string>();

  async find(repeatKey: string): Promise<string | null> {
    return this.answers.get(repeatKey) ?? null;
  }

  async save(repeatKey: string, answer: string): Promise<void> {
    if (!this.answers.has(repeatKey)) this.answers.set(repeatKey, answer);
  }
}

export type WorkflowHandlerConfig = {
  /** The environment's workflow signing secret. */
  secret: string;
  /** The secret before it. Set it only while you replace one. */
  previousSecret?: string;
  /** Required with `step`. */
  results?: WorkflowResultStore;
  /** Does the work of one call within 30 seconds. Use `workflowKey` and `stepKey` to choose what to do. */
  step?: (call: WorkflowStepCall) => Promise<WorkflowStepAnswer> | WorkflowStepAnswer;
  /**
   * Takes a decision about one of your app's reviews. The same one can come again, so make it safe to repeat. Custd
   * tries again after an error.
   */
  decision?: (call: ReviewDecisionCall) => Promise<void> | void;
  /** Hears why your step, your decision function or the result store failed. Custd is told only that it failed. */
  onError?: (error: unknown) => void;
};

/** One call from Custd. */
export type WorkflowRequest = {
  /** The X-Custd-Workflow-Signature header exactly as received. */
  signature: unknown;
  /** The X-Custd-Workflow-Signature-Previous header exactly as received. */
  previousSignature?: unknown;
  /** The raw request bytes, before any JSON parsing. */
  body: Uint8Array;
};

export type WorkflowResponse = { status: number; headers: Record<string, string>; body: string };

class CallFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
  }
}

const invalidRequest = () => new CallFailure(400, "invalid_request", "The request is not a workflow call.");
const notHandled = () => new CallFailure(501, "not_handled", "The app does not take this kind of call.");
const invalidAnswer = (message: string, cause?: unknown) => new CallFailure(500, "invalid_answer", message, cause);
const storeFailed = (cause: unknown) =>
  new CallFailure(500, "result_store_failed", "The app could not reach its saved results.", cause);

/**
 * Answers the calls Custd makes to your app for its durable workflows and app reviews. It checks the signature, answers the test call
 * that proves the address is yours, and answers a repeated call from the saved result.
 *
 * A step can still run twice when your app stops after the work and before the result is saved, or when an earlier
 * attempt is still busy. Make the work itself safe to repeat, or use `repeatKey` as its idempotency key.
 */
export class WorkflowHandler {
  constructor(private readonly config: WorkflowHandlerConfig) {
    if (!config.secret || !(config.step || config.decision)) {
      throw new Error("custd: a workflow handler needs the signing secret, and a step or a decision function");
    }
    if (config.step && !config.results) throw new Error("custd: a workflow handler with a step needs a result store");
  }

  /** Answers one call. Never throws: a failure is a response with `{ error, message }`. */
  async handle(request: WorkflowRequest): Promise<WorkflowResponse> {
    try {
      return respond(200, await this.answer(request));
    } catch (error) {
      return this.fail(error);
    }
  }

  private fail(error: unknown): WorkflowResponse {
    if (error instanceof WorkflowRefusal) return respond(422, JSON.stringify({ reason: error.reason }));
    const failure = error instanceof CallFailure ? error : new CallFailure(500, "step_failed", "The step failed.");
    if (failure.status === 500 && this.config.onError) {
      try {
        this.config.onError(error);
      } catch {
        // Never let an error logger break handle()'s no-throw contract.
      }
    }
    return respond(failure.status, JSON.stringify({ error: failure.code, message: failure.message }));
  }

  private async answer(request: WorkflowRequest): Promise<string> {
    if (request == null || !(request.body instanceof Uint8Array)) throw invalidRequest();
    const { signature, previousSignature, body } = request;
    if (body.length > MAX_BODY_BYTES) throw new CallFailure(413, "body_too_large", "The request is too large.");
    const { secret, previousSecret } = this.config;
    if (!verifyCustdSignature({ secret, previousSecret, header: signature, previousHeader: previousSignature, body })) {
      throw new CallFailure(401, "invalid_signature", "The signature is not valid.");
    }
    const { type, ...call } = parseCall(body);
    if (type === "test" && isText(call.challenge)) {
      return JSON.stringify({ proof: createHmac("sha256", secret).update(call.challenge).digest("hex") });
    }
    if (!isText(call.repeatKey)) throw invalidRequest();
    if (type === "step" && isValidStepCall(call)) return this.once(call as WorkflowStepCall);
    if (type === "review_decision" && isValidDecisionCall(call)) return this.decide(call as ReviewDecisionCall);
    throw invalidRequest();
  }

  /** Answers from the saved result, or runs the step and saves its answer first. */
  private async once(call: WorkflowStepCall): Promise<string> {
    const { results, step } = this.config;
    if (!step || !results) throw notHandled();
    const saved = await attempt(() => results.find(call.repeatKey));
    if (saved !== null) return saved;
    const answer = encodeAnswer(await step(call), call.nextSteps);
    await attempt(() => results.save(call.repeatKey, answer));
    return answer;
  }

  private async decide(call: ReviewDecisionCall): Promise<string> {
    if (!this.config.decision) throw notHandled();
    try {
      await this.config.decision(call);
    } catch (error) {
      throw new CallFailure(500, "decision_failed", "The app did not take the decision.", error);
    }
    return "{}";
  }
}

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";
const isOptionalText = (value: unknown): boolean => value === undefined || value === null || typeof value === "string";
const isNextSteps = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every(isText);
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isValidStepCall(call: Record<string, unknown>): boolean {
  return (
    Number.isInteger(call.attempt) &&
    isNextSteps(call.nextSteps) &&
    isText(call.runUuid) &&
    isText(call.workflowKey) &&
    Number.isInteger(call.workflowVersion) &&
    isText(call.stepKey) &&
    isOptionalText(call.reference)
  );
}

function isValidDecisionCall(call: Record<string, unknown>): boolean {
  if (
    !Number.isInteger(call.attempt) ||
    !isText(call.environmentUuid) ||
    !isText(call.typeKey) ||
    !isText(call.fingerprint) ||
    typeof call.coversMatching !== "boolean" ||
    !isOptionalText(call.reference) ||
    !isObject(call.decision)
  ) {
    return false;
  }
  const { decisionUuid, number, answer, decidedAt, reviewUuid, decidedBy, reason } = call.decision;
  if (
    !isText(decisionUuid) ||
    !Number.isInteger(number) ||
    !isText(answer) ||
    !isText(decidedAt) ||
    !isText(reviewUuid) ||
    !isOptionalText(reason) ||
    !isObject(decidedBy)
  ) {
    return false;
  }
  return (
    (decidedBy.kind === "person" || decidedBy.kind === "program") &&
    isText(decidedBy.id) &&
    isOptionalText(decidedBy.name)
  );
}

async function attempt<T>(use: () => Promise<T>): Promise<T> {
  try {
    return await use();
  } catch (error) {
    throw storeFailed(error);
  }
}

function respond(status: number, body: string): WorkflowResponse {
  return { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body };
}

function parseCall(body: Uint8Array): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw invalidRequest();
  }
  if (!isObject(value)) throw invalidRequest();
  return value;
}

/** Refuses an answer Custd would refuse: once saved, every retry would get it again. */
function encodeAnswer(answer: WorkflowStepAnswer, nextSteps: string[]): string {
  const { output, next, progress, repeat } = answer;
  if (progress) {
    if (!Number.isInteger(progress.done) || (progress.total !== undefined && !Number.isInteger(progress.total))) {
      throw invalidAnswer("progress counts must be whole numbers");
    }
    if (progress.done < 0 || (progress.total ?? 0) < 0) {
      throw invalidAnswer("progress counts cannot be negative");
    }
  }
  checkSize(output, MAX_OUTPUT_BYTES, "the output is larger than 64 KB; store the data and send its id");
  let normalizedRepeat: WorkflowStepRepeat | undefined;
  if (repeat) {
    if (next || (output ?? null) !== null) throw invalidAnswer("an answer with repeat has no next and no output");
    const { afterSeconds = 0, position } = repeat;
    if (!Number.isInteger(afterSeconds) || afterSeconds < 0 || afterSeconds > MAX_AFTER_SECONDS) {
      throw invalidAnswer(`afterSeconds must be 0 to ${MAX_AFTER_SECONDS}`);
    }
    checkSize(position, MAX_POSITION_BYTES, "the position is larger than 4 KB");
    normalizedRepeat = {};
    if (position !== undefined && position !== null) normalizedRepeat.position = position;
    if (afterSeconds > 0) normalizedRepeat.afterSeconds = afterSeconds;
  } else if (next ? !nextSteps.includes(next) : nextSteps.length > 1) {
    throw invalidAnswer(`next must be one of: ${nextSteps.join(", ")}`);
  }
  const normalized: Record<string, unknown> = {};
  if (output !== undefined && output !== null) normalized.output = output;
  if (next) normalized.next = next;
  if (progress) {
    const p: Record<string, unknown> = { done: progress.done };
    if (progress.total !== undefined) p.total = progress.total;
    if (progress.message !== undefined) p.message = progress.message;
    normalized.progress = p;
  }
  if (normalizedRepeat) normalized.repeat = normalizedRepeat;
  const encoded = JSON.stringify(normalized);
  if (new TextEncoder().encode(encoded).length > MAX_ANSWER_BYTES) {
    throw invalidAnswer("the answer is larger than 96 KB");
  }
  return encoded;
}

function checkSize(value: unknown, maxBytes: number, tooLarge: string): void {
  let encoded: string | undefined;
  try {
    encoded = JSON.stringify(value);
  } catch (cause) {
    throw invalidAnswer("the answer cannot be written as JSON", cause);
  }
  if (encoded && new TextEncoder().encode(encoded).length > maxBytes) throw invalidAnswer(tooLarge);
}
