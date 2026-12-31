import type { ReviewDecision } from "./reviews.js";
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
export type WorkflowProgress = {
    done: number;
    total?: number;
    message?: string;
};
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
export declare class WorkflowRefusal extends Error {
    readonly reason: string;
    readonly name = "WorkflowRefusal";
    constructor(reason: string);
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
export declare class MemoryWorkflowResultStore implements WorkflowResultStore {
    private readonly answers;
    find(repeatKey: string): Promise<string | null>;
    save(repeatKey: string, answer: string): Promise<void>;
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
export type WorkflowResponse = {
    status: number;
    headers: Record<string, string>;
    body: string;
};
/**
 * Answers the calls Custd makes to your app for its durable workflows and app reviews. It checks the signature, answers the test call
 * that proves the address is yours, and answers a repeated call from the saved result.
 *
 * A step can still run twice when your app stops after the work and before the result is saved, or when an earlier
 * attempt is still busy. Make the work itself safe to repeat, or use `repeatKey` as its idempotency key.
 */
export declare class WorkflowHandler {
    private readonly config;
    constructor(config: WorkflowHandlerConfig);
    /** Answers one call. Never throws: a failure is a response with `{ error, message }`. */
    handle(request: WorkflowRequest): Promise<WorkflowResponse>;
    private fail;
    private answer;
    /** Answers from the saved result, or runs the step and saves its answer first. */
    private once;
    private decide;
}
