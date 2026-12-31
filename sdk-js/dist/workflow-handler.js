import { createHmac } from "node:crypto";
import { verifyCustdSignature } from "./custd-signature.js";
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_OUTPUT_BYTES = 64 * 1024;
const MAX_POSITION_BYTES = 4 * 1024;
const MAX_ANSWER_BYTES = 96 * 1024;
const MAX_AFTER_SECONDS = 24 * 60 * 60;
/**
 * Throw this from a step to stop the run at once. Custd shows the reason, at most 500 characters, on the run, which then
 * needs attention. After any other error Custd tries the step again.
 */
export class WorkflowRefusal extends Error {
    constructor(reason) {
        super(reason);
        this.reason = reason;
        this.name = "WorkflowRefusal";
    }
}
/**
 * For tests only: it forgets every result when the process stops, and other servers of your app cannot see it.
 */
export class MemoryWorkflowResultStore {
    constructor() {
        this.answers = new Map();
    }
    async find(repeatKey) {
        return this.answers.get(repeatKey) ?? null;
    }
    async save(repeatKey, answer) {
        if (!this.answers.has(repeatKey))
            this.answers.set(repeatKey, answer);
    }
}
class CallFailure extends Error {
    constructor(status, code, message, cause) {
        super(message);
        this.status = status;
        this.code = code;
        this.cause = cause;
    }
}
const invalidRequest = () => new CallFailure(400, "invalid_request", "The request is not a workflow call.");
const notHandled = () => new CallFailure(501, "not_handled", "The app does not take this kind of call.");
const invalidAnswer = (message, cause) => new CallFailure(500, "invalid_answer", message, cause);
const storeFailed = (cause) => new CallFailure(500, "result_store_failed", "The app could not reach its saved results.", cause);
/**
 * Answers the calls Custd makes to your app for its durable workflows and app reviews. It checks the signature, answers the test call
 * that proves the address is yours, and answers a repeated call from the saved result.
 *
 * A step can still run twice when your app stops after the work and before the result is saved, or when an earlier
 * attempt is still busy. Make the work itself safe to repeat, or use `repeatKey` as its idempotency key.
 */
export class WorkflowHandler {
    constructor(config) {
        this.config = config;
        if (!config.secret || !(config.step || config.decision)) {
            throw new Error("custd: a workflow handler needs the signing secret, and a step or a decision function");
        }
        if (config.step && !config.results)
            throw new Error("custd: a workflow handler with a step needs a result store");
    }
    /** Answers one call. Never throws: a failure is a response with `{ error, message }`. */
    async handle(request) {
        try {
            return respond(200, await this.answer(request));
        }
        catch (error) {
            return this.fail(error);
        }
    }
    fail(error) {
        if (error instanceof WorkflowRefusal)
            return respond(422, JSON.stringify({ reason: error.reason }));
        const failure = error instanceof CallFailure ? error : new CallFailure(500, "step_failed", "The step failed.");
        if (failure.status === 500 && this.config.onError) {
            try {
                this.config.onError(error);
            }
            catch {
                // Never let an error logger break handle()'s no-throw contract.
            }
        }
        return respond(failure.status, JSON.stringify({ error: failure.code, message: failure.message }));
    }
    async answer(request) {
        if (request == null || !(request.body instanceof Uint8Array))
            throw invalidRequest();
        const { signature, previousSignature, body } = request;
        if (body.length > MAX_BODY_BYTES)
            throw new CallFailure(413, "body_too_large", "The request is too large.");
        const { secret, previousSecret } = this.config;
        if (!verifyCustdSignature({ secret, previousSecret, header: signature, previousHeader: previousSignature, body })) {
            throw new CallFailure(401, "invalid_signature", "The signature is not valid.");
        }
        const { type, ...call } = parseCall(body);
        if (type === "test" && isText(call.challenge)) {
            return JSON.stringify({ proof: createHmac("sha256", secret).update(call.challenge).digest("hex") });
        }
        if (!isText(call.repeatKey))
            throw invalidRequest();
        if (type === "step" && isValidStepCall(call))
            return this.once(call);
        if (type === "review_decision" && isValidDecisionCall(call))
            return this.decide(call);
        throw invalidRequest();
    }
    /** Answers from the saved result, or runs the step and saves its answer first. */
    async once(call) {
        const { results, step } = this.config;
        if (!step || !results)
            throw notHandled();
        const saved = await attempt(() => results.find(call.repeatKey));
        if (saved !== null)
            return saved;
        const answer = encodeAnswer(await step(call), call.nextSteps);
        await attempt(() => results.save(call.repeatKey, answer));
        return answer;
    }
    async decide(call) {
        if (!this.config.decision)
            throw notHandled();
        try {
            await this.config.decision(call);
        }
        catch (error) {
            throw new CallFailure(500, "decision_failed", "The app did not take the decision.", error);
        }
        return "{}";
    }
}
const isText = (value) => typeof value === "string" && value !== "";
const isOptionalText = (value) => value === undefined || value === null || typeof value === "string";
const isNextSteps = (value) => Array.isArray(value) && value.length > 0 && value.every(isText);
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function isValidStepCall(call) {
    return (Number.isInteger(call.attempt) &&
        isNextSteps(call.nextSteps) &&
        isText(call.runUuid) &&
        isText(call.workflowKey) &&
        Number.isInteger(call.workflowVersion) &&
        isText(call.stepKey) &&
        isOptionalText(call.reference));
}
function isValidDecisionCall(call) {
    if (!Number.isInteger(call.attempt) ||
        !isText(call.environmentUuid) ||
        !isText(call.typeKey) ||
        !isText(call.fingerprint) ||
        typeof call.coversMatching !== "boolean" ||
        !isOptionalText(call.reference) ||
        !isObject(call.decision)) {
        return false;
    }
    const { decisionUuid, number, answer, decidedAt, reviewUuid, decidedBy, reason } = call.decision;
    if (!isText(decisionUuid) ||
        !Number.isInteger(number) ||
        !isText(answer) ||
        !isText(decidedAt) ||
        !isText(reviewUuid) ||
        !isOptionalText(reason) ||
        !isObject(decidedBy)) {
        return false;
    }
    return ((decidedBy.kind === "person" || decidedBy.kind === "program") &&
        isText(decidedBy.id) &&
        isOptionalText(decidedBy.name));
}
async function attempt(use) {
    try {
        return await use();
    }
    catch (error) {
        throw storeFailed(error);
    }
}
function respond(status, body) {
    return { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body };
}
function parseCall(body) {
    let value;
    try {
        value = JSON.parse(new TextDecoder().decode(body));
    }
    catch {
        throw invalidRequest();
    }
    if (!isObject(value))
        throw invalidRequest();
    return value;
}
/** Refuses an answer Custd would refuse: once saved, every retry would get it again. */
function encodeAnswer(answer, nextSteps) {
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
    let normalizedRepeat;
    if (repeat) {
        if (next || (output ?? null) !== null)
            throw invalidAnswer("an answer with repeat has no next and no output");
        const { afterSeconds = 0, position } = repeat;
        if (!Number.isInteger(afterSeconds) || afterSeconds < 0 || afterSeconds > MAX_AFTER_SECONDS) {
            throw invalidAnswer(`afterSeconds must be 0 to ${MAX_AFTER_SECONDS}`);
        }
        checkSize(position, MAX_POSITION_BYTES, "the position is larger than 4 KB");
        normalizedRepeat = {};
        if (position !== undefined && position !== null)
            normalizedRepeat.position = position;
        if (afterSeconds > 0)
            normalizedRepeat.afterSeconds = afterSeconds;
    }
    else if (next ? !nextSteps.includes(next) : nextSteps.length > 1) {
        throw invalidAnswer(`next must be one of: ${nextSteps.join(", ")}`);
    }
    const normalized = {};
    if (output !== undefined && output !== null)
        normalized.output = output;
    if (next)
        normalized.next = next;
    if (progress) {
        const p = { done: progress.done };
        if (progress.total !== undefined)
            p.total = progress.total;
        if (progress.message !== undefined)
            p.message = progress.message;
        normalized.progress = p;
    }
    if (normalizedRepeat)
        normalized.repeat = normalizedRepeat;
    const encoded = JSON.stringify(normalized);
    if (new TextEncoder().encode(encoded).length > MAX_ANSWER_BYTES) {
        throw invalidAnswer("the answer is larger than 96 KB");
    }
    return encoded;
}
function checkSize(value, maxBytes, tooLarge) {
    let encoded;
    try {
        encoded = JSON.stringify(value);
    }
    catch (cause) {
        throw invalidAnswer("the answer cannot be written as JSON", cause);
    }
    if (encoded && new TextEncoder().encode(encoded).length > maxBytes)
        throw invalidAnswer(tooLarge);
}
