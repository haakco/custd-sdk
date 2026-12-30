import { type ApiRequester, type ApiResponder, type RequestOptions } from "./request.js";
/** Create review request. */
export type CreateReviewRequest = {
    typeKey: string;
    /** Your id for it. Erasure uses it. 1 to 500 characters. */
    reference: string;
    /** A checksum, say. A new one is a new review. 1 to 200 characters. */
    fingerprint: string;
    /** One line that tells a person what this is about. 1 to 200 characters. */
    title: string;
    /** Up to 64 KB, stored encrypted. 1 to 20 items. */
    evidence: ReviewEvidence[];
};
/** Create review response. */
export type CreateReviewResponse = {
    /** False when it was already there. The earlier title and evidence stay. */
    created: boolean;
    review: Review;
};
/** Decide review request. */
export type DecideReviewRequest = {
    /** The key of one of the type's answers. */
    answer: string;
    /** Why. It is stored encrypted and sent to your app. 1 to 2000 characters. */
    reason: string;
};
/** Decide review response. */
export type DecideReviewResponse = {
    /** False when it repeats the last decision, so nothing was added. */
    recorded: boolean;
    review: Review;
};
/** Declare review type request. */
export type DeclareReviewTypeRequest = {
    /** What a person sees, for example Flagged file. 1 to 200 characters. */
    name: string;
    /** In the order a person sees them. 1 to 20 items. */
    answers: ReviewAnswer[];
    /** One decision covers all with the same fingerprint. */
    coversMatching?: boolean;
};
/** Erase reviews response. */
export type EraseReviewsResponse = {
    deletedReviews: number;
};
/** List company reviews status. */
export type ReviewStatus = "waiting" | "decided" | "replaced";
/** List review decisions response. */
export type ListReviewDecisionsResponse = {
    decisions: ReviewDecision[];
    nextCursor?: string;
};
/** List review types response. */
export type ListReviewTypesResponse = {
    reviewTypes: ReviewType[];
};
/** List reviews response. */
export type ListReviewsResponse = {
    reviews: Review[];
    nextCursor?: string;
};
/** Review. */
export type Review = {
    reviewUuid: string;
    environmentUuid: string;
    /** replaced: a newer fingerprint came. */
    status: ReviewStatus;
    createdAt: string;
    updatedAt: string;
    typeKey: string;
    typeName: string;
    reference: string;
    fingerprint: string;
    title: string;
    /** What counts now. It may have been given on another review. */
    decision?: ReviewDecision;
};
/** Review answer. */
export type ReviewAnswer = {
    /** What your app reads. */
    key: string;
    /** What a person sees. 1 to 200 characters. */
    name: string;
    /** Only a person with their own sign-in may give it, not an assistant. */
    personOnly?: boolean;
};
/** Review decider. */
export type ReviewDecider = {
    /** A server key, a machine and an assistant are programs. */
    kind: ReviewDeciderKind;
    /** A user UUID, or client: and an id. An assistant has the UUID of who let it act. */
    id: string;
    name?: string;
};
/** A server key, a machine and an assistant are programs. */
export type ReviewDeciderKind = "person" | "program";
/** Review decision. */
export type ReviewDecision = {
    decisionUuid: string;
    /** Counts up from 1. The highest is the one that counts. */
    number: number;
    answer: string;
    decidedBy: ReviewDecider;
    decidedAt: string;
    /** The review it was given on. */
    reviewUuid: string;
    /** Empty once the review it was written on is erased. */
    reason?: string;
    /** Absent when there was no call address. */
    webhook?: ReviewWebhook;
};
/** Review detail. */
export type ReviewDetail = {
    /** Untrusted text. Show it as text and never run it. */
    evidence: ReviewEvidence[];
    /** The type, with the answers that are allowed now. */
    reviewType: ReviewType;
    reviewUuid: string;
    environmentUuid: string;
    /** replaced: a newer fingerprint came. */
    status: ReviewStatus;
    createdAt: string;
    updatedAt: string;
    typeKey: string;
    typeName: string;
    reference: string;
    fingerprint: string;
    title: string;
    /** What counts now. It may have been given on another review. */
    decision?: ReviewDecision;
};
/** Review evidence. */
export type ReviewEvidence = {
    /** What the text is, for example Changed lines. 1 to 200 characters. */
    name: string;
    /** Shown as it is and never run. At least 1 character. */
    text: string;
};
/** Review type. */
export type ReviewType = {
    typeKey: string;
    name: string;
    answers: ReviewAnswer[];
    coversMatching: boolean;
    updatedAt: string;
};
/** Review webhook. */
export type ReviewWebhook = {
    /** due also while workflows are off. */
    state: ReviewWebhookState;
    attempts: number;
    deliveredAt?: string;
    lastError?: string;
    nextAt?: string;
};
/** due also while workflows are off. */
export type ReviewWebhookState = "due" | "delivered" | "replaced" | "failed";
/** What `listCompanyReviews` asks for. */
export type ListCompanyReviewsQuery = {
    /** The nextCursor of the page before. */
    cursor?: string;
    /** 1 to 100. Default 50. */
    limit?: number;
    status?: ReviewStatus;
    typeKey?: string;
    /** Exactly this reference. */
    reference?: string;
    /** Exactly this fingerprint. */
    fingerprint?: string;
    /** Only reviews whose current decision has this answer. */
    answer?: string;
    /** Only this environment's reviews. */
    environmentUuid?: string;
};
/** What `listReviews` asks for. */
export type ListReviewsQuery = {
    /** The nextCursor of the page before. */
    cursor?: string;
    /** 1 to 100. Default 50. */
    limit?: number;
    status?: ReviewStatus;
    typeKey?: string;
    /** Exactly this reference. */
    reference?: string;
    /** Exactly this fingerprint. */
    fingerprint?: string;
    /** Only reviews whose current decision has this answer. */
    answer?: string;
};
/** What `listReviewDecisions` asks for. */
export type ListReviewDecisionsQuery = {
    /** The nextCursor of the page before. */
    cursor?: string;
    /** 1 to 100. Default 50. */
    limit?: number;
};
/** App reviews: your app asks for a decision, and a person or a program decides with a reason. */
export declare class ReviewsClient {
    private readonly request;
    private readonly respond;
    constructor(request: ApiRequester, respond: ApiResponder);
    /** List reviews across all your environments, waiting ones first. */
    listCompanyReviews(query?: ListCompanyReviewsQuery, options?: RequestOptions): Promise<ListReviewsResponse>;
    /**
     * Download review types, reviews and decisions as one ReviewExportLine a line.
     * @param reference Only the reviews about this reference.
     */
    exportReviews(environmentUuid: string, reference?: string, options?: RequestOptions): Promise<Uint8Array>;
    /** Ask for a review; answers 200 with the earlier one when the same was asked before. */
    createReview(environmentUuid: string, body: CreateReviewRequest, options?: RequestOptions): Promise<CreateReviewResponse>;
    /** List an environment's reviews, waiting ones first. */
    listReviews(environmentUuid: string, query?: ListReviewsQuery, options?: RequestOptions): Promise<ListReviewsResponse>;
    /** Read a review with its evidence, its decision and the allowed answers. */
    getReview(environmentUuid: string, reviewUuid: string, options?: RequestOptions): Promise<ReviewDetail>;
    /** Decide a review; answers 200 when the same decision was already the last one. */
    decideReview(environmentUuid: string, reviewUuid: string, body: DecideReviewRequest, options?: RequestOptions): Promise<DecideReviewResponse>;
    /** List every decision about a review, the newest first. */
    listReviewDecisions(environmentUuid: string, reviewUuid: string, query?: ListReviewDecisionsQuery, options?: RequestOptions): Promise<ListReviewDecisionsResponse>;
    /**
     * Delete every review about a reference, with its evidence and reasons.
     * @param reference The reference the reviews were created with, percent-encoded.
     */
    eraseReviewReference(environmentUuid: string, reference: string, options?: RequestOptions): Promise<EraseReviewsResponse>;
    /** List the declared review types. */
    listReviewTypes(environmentUuid: string, options?: RequestOptions): Promise<ListReviewTypesResponse>;
    /** Read a review type. */
    getReviewType(environmentUuid: string, typeKey: string, options?: RequestOptions): Promise<ReviewType>;
    /** Declare a review type; only a person can open or drop an answer reserved for a person. */
    declareReviewType(environmentUuid: string, typeKey: string, body: DeclareReviewTypeRequest, options?: RequestOptions): Promise<ReviewType>;
}
