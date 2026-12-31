import { type ApiRequester, type ApiResponder, type RequestOptions } from "./request.js";
/** Definition. */
export type WorkflowDefinition = {
    workflowKey: string;
    name: string;
    version: number;
    steps: WorkflowStep[];
    publishedAt: string;
};
/** Erasure response. */
export type WorkflowErasureResponse = {
    deletedRuns: number;
};
/** Failure. */
export type WorkflowFailure = {
    code: WorkflowFailureCode;
    message: string;
    /** What your address answered, when it did. */
    httpStatus?: number;
};
/** Failure code. */
export type WorkflowFailureCode = "refused" | "no_answer" | "unexpected_status" | "answer_not_understood" | "step_limit_reached" | "repeat_limit_reached" | "data_unreadable" | "calls_lost";
/** List company workflow runs status. */
export type WorkflowRunStatus = "running" | "waiting" | "needs_attention" | "completed" | "cancelled";
/** List definitions response. */
export type ListWorkflowDefinitionsResponse = {
    definitions: WorkflowDefinition[];
};
/** List environments response. */
export type ListWorkflowEnvironmentsResponse = {
    environments: WorkflowSettings[];
};
/** List runs response. */
export type ListWorkflowRunsResponse = {
    runs: WorkflowRun[];
    nextCursor?: string;
};
/** List steps response. */
export type ListWorkflowRunStepsResponse = {
    steps: WorkflowStepRun[];
    nextCursor?: string;
};
/** Publish request. */
export type PublishWorkflowRequest = {
    /** At most 200 characters. */
    name: string;
    /** The first step runs first. 1 to 50 items. */
    steps: WorkflowStep[];
};
/** Put settings request. */
export type PutWorkflowSettingsRequest = {
    /** Off pauses every run where it is and holds review webhooks; on lets them go on. */
    enabled: boolean;
    /** The https address step calls and review webhooks go to. At most 2048 characters. */
    callUrl: string;
    /** Calls at once. 1 to 10. Default 10. */
    maxConcurrentCalls?: number;
    /** How long finished runs are kept. 1 to 30. Default 30. */
    retentionDays?: number;
};
/** Rotate secret request. */
export type RotateWorkflowSecretRequest = {
    /** End the old secret now instead of after 24 hours. */
    revokePrevious?: boolean;
};
/** Run. */
export type WorkflowRun = {
    runUuid: string;
    status: WorkflowRunStatus;
    environmentUuid: string;
    workflowKey: string;
    workflowVersion: number;
    stepKey: string;
    /** Counts every step entered, repeats included. */
    stepNumber: number;
    /** How many of them were repeats. */
    repeatCount: number;
    /** Calls made for the present step. */
    attempt: number;
    startedAt: string;
    updatedAt: string;
    /** Why the run needs attention, or why the last attempt failed. */
    failure?: WorkflowFailure;
    finishedAt?: string;
    /** When the run moves next: the end of a wait, or the next attempt. */
    nextAt?: string;
    /** The last progress a step reported. */
    progress?: WorkflowRunProgress;
    reference?: string;
    uniqueKey?: string;
};
/** Run detail. */
export type WorkflowRunDetail = {
    /** What the run was started with. */
    input: unknown;
    runUuid: string;
    status: WorkflowRunStatus;
    environmentUuid: string;
    workflowKey: string;
    workflowVersion: number;
    stepKey: string;
    /** Counts every step entered, repeats included. */
    stepNumber: number;
    /** How many of them were repeats. */
    repeatCount: number;
    /** Calls made for the present step. */
    attempt: number;
    startedAt: string;
    updatedAt: string;
    /** Why the run needs attention, or why the last attempt failed. */
    failure?: WorkflowFailure;
    finishedAt?: string;
    /** The output of the last finished call. */
    lastOutput?: unknown;
    /** When the run moves next: the end of a wait, or the next attempt. */
    nextAt?: string;
    /** The saved position of a step that repeats. */
    position?: unknown;
    /** The last progress a step reported. */
    progress?: WorkflowRunProgress;
    reference?: string;
    uniqueKey?: string;
};
/** Run progress. */
export type WorkflowRunProgress = {
    reportedAt: string;
    /** At least 0. */
    done: number;
    /** At most 1000 characters. */
    message?: string;
    /** Left out when the client does not know it yet. At least 0. */
    total?: number;
};
/** Settings response. */
export type WorkflowSettings = {
    environmentUuid: string;
    enabled: boolean;
    callUrl: string;
    maxConcurrentCalls: number;
    retentionDays: number;
    maxActiveRuns: number;
    updatedAt?: string;
    /** When the address proved to be yours. Runs need it. */
    verifiedAt?: string;
};
/** Signing secret response. */
export type WorkflowSigningSecret = {
    /** Checks X-Custd-Workflow-Signature. Secret: never log it. */
    signingSecret: string;
    previousSecretExpiresAt?: string;
    /** Checks X-Custd-Workflow-Signature-Previous. Secret: never log it. */
    previousSigningSecret?: string;
};
/** Start run request. */
export type StartWorkflowRunRequest = {
    workflowKey: string;
    /** A JSON object up to 64 KB, sent with every step call. */
    input?: unknown;
    /** Your id for what the run is about. Erasure uses it. At most 200 characters. */
    reference?: string;
    /** A start returns the unfinished run with this key. At most 200 characters. */
    uniqueKey?: string;
};
/** Start run response. */
export type StartWorkflowRunResponse = {
    /** False when an earlier run is returned instead of a new one. */
    started: boolean;
    run: WorkflowRun;
};
/** Step. */
export type WorkflowStep = {
    /** Lower-case letters, digits, '-' and '_', at most 64. */
    key: string;
    kind: WorkflowStepKind;
    /** The steps that may follow; 'end' finishes the run. At least 1 item. */
    next: string[];
    /** Wait only: days of 24 hours, added to the other lengths. At least 0. */
    days?: number;
    /** Wait only: hours, added to the other lengths. At least 0. */
    hours?: number;
    /** Wait only: minutes, added to the other lengths. At least 0. */
    minutes?: number;
    /** Wait only: seconds, added to the other lengths. At least 0. */
    seconds?: number;
    /** Wait only: the top-level input field with the RFC 3339 date to wait for. */
    untilInput?: string;
};
/** Step kind. */
export type WorkflowStepKind = "call" | "wait";
/** Step run. */
export type WorkflowStepRun = {
    stepNumber: number;
    stepKey: string;
    kind: WorkflowStepKind;
    /** 1, and one more each time the step repeats itself. */
    batch: number;
    state: WorkflowStepState;
    attempts: number;
    failure?: WorkflowFailure;
    finishedAt?: string;
    nextAt?: string;
    output?: unknown;
    startedAt?: string;
};
/** Step run state. */
export type WorkflowStepState = "due" | "waiting" | "calling" | "retrying" | "done" | "failed" | "cancelled";
/** Usage day. */
export type WorkflowUsageDay = {
    day: string;
    runsStarted: number;
    stepsFinished: number;
    /** Retries included. */
    callsMade: number;
};
/** Usage response. */
export type WorkflowUsage = {
    days: WorkflowUsageDay[];
};
/** What `listWorkflowRuns` asks for. */
export type ListWorkflowRunsQuery = {
    /** The nextCursor of the page before. */
    cursor?: string;
    /** 1 to 100. Default 50. */
    limit?: number;
    status?: WorkflowRunStatus;
    reference?: string;
    workflowKey?: string;
};
/** What `listWorkflowRunSteps` asks for. */
export type ListWorkflowRunStepsQuery = {
    /** The nextCursor of the page before. */
    cursor?: string;
    /** 1 to 100. Default 50. */
    limit?: number;
};
/** What `listCompanyWorkflowRuns` asks for. */
export type ListCompanyWorkflowRunsQuery = {
    /** The nextCursor of the page before. */
    cursor?: string;
    /** 1 to 100. Default 50. */
    limit?: number;
    status?: WorkflowRunStatus;
    reference?: string;
    workflowKey?: string;
    /** Only this environment's runs. */
    environmentUuid?: string;
};
/** Durable workflows: Custd calls your app for each step, saves the answer and decides what comes next. */
export declare class WorkflowsClient {
    private readonly request;
    private readonly respond;
    constructor(request: ApiRequester, respond: ApiResponder);
    /** List your environments that have workflow settings. */
    listWorkflowEnvironments(options?: RequestOptions): Promise<ListWorkflowEnvironmentsResponse>;
    /** List the published workflows. */
    listWorkflowDefinitions(environmentUuid: string, options?: RequestOptions): Promise<ListWorkflowDefinitionsResponse>;
    /** Read a workflow's latest version. */
    getWorkflowDefinition(environmentUuid: string, workflowKey: string, options?: RequestOptions): Promise<WorkflowDefinition>;
    /** Publish a workflow; runs that have started keep their version. */
    publishWorkflowDefinition(environmentUuid: string, workflowKey: string, body: PublishWorkflowRequest, options?: RequestOptions): Promise<WorkflowDefinition>;
    /**
     * Download workflows and runs as one ExportLine a line.
     * @param reference Only the runs about this reference.
     */
    exportWorkflowData(environmentUuid: string, reference?: string, options?: RequestOptions): Promise<Uint8Array>;
    /**
     * Delete every run about a reference, finished or not.
     * @param reference The reference the runs were started with, percent-encoded.
     */
    eraseWorkflowReference(environmentUuid: string, reference: string, options?: RequestOptions): Promise<WorkflowErasureResponse>;
    /** Start a run; answers 200 with the earlier run when one is returned instead. */
    startWorkflowRun(environmentUuid: string, body: StartWorkflowRunRequest, options?: RequestOptions): Promise<StartWorkflowRunResponse>;
    /** List an environment's runs. */
    listWorkflowRuns(environmentUuid: string, query?: ListWorkflowRunsQuery, options?: RequestOptions): Promise<ListWorkflowRunsResponse>;
    /** Read a run with its progress, input and last output. */
    getWorkflowRun(environmentUuid: string, runUuid: string, options?: RequestOptions): Promise<WorkflowRunDetail>;
    /** Stop a run's future steps. */
    cancelWorkflowRun(environmentUuid: string, runUuid: string, options?: RequestOptions): Promise<WorkflowRun>;
    /** Try the failed step again on a run that needs attention. */
    retryWorkflowRun(environmentUuid: string, runUuid: string, options?: RequestOptions): Promise<WorkflowRun>;
    /** List a run's steps in the order they ran. */
    listWorkflowRunSteps(environmentUuid: string, runUuid: string, query?: ListWorkflowRunStepsQuery, options?: RequestOptions): Promise<ListWorkflowRunStepsResponse>;
    /** Read an environment's workflow settings. */
    getWorkflowSettings(environmentUuid: string, options?: RequestOptions): Promise<WorkflowSettings>;
    /** Turn workflows on or off and set where calls go. */
    putWorkflowSettings(environmentUuid: string, body: PutWorkflowSettingsRequest, options?: RequestOptions): Promise<WorkflowSettings>;
    /** Send a signed test call, which has to succeed before runs can start. */
    testWorkflowSettings(environmentUuid: string, options?: RequestOptions): Promise<WorkflowSettings>;
    /** Read the secret that signs calls to your app. */
    getWorkflowSigningSecret(environmentUuid: string, options?: RequestOptions): Promise<WorkflowSigningSecret>;
    /** Replace the signing secret. */
    rotateWorkflowSigningSecret(environmentUuid: string, body?: RotateWorkflowSecretRequest, options?: RequestOptions): Promise<WorkflowSigningSecret>;
    /**
     * Count runs, steps and calls a day.
     * @param days Days to go back, today included. 1 to 366. Default 30.
     */
    getWorkflowUsage(environmentUuid: string, days?: number, options?: RequestOptions): Promise<WorkflowUsage>;
    /** List runs across all your environments. */
    listCompanyWorkflowRuns(query?: ListCompanyWorkflowRunsQuery, options?: RequestOptions): Promise<ListWorkflowRunsResponse>;
}
