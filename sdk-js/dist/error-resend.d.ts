/** Of a try. No status means that no answer came. */
export type ErrorSendAnswer = {
    status?: number;
    retryAfter?: string | null;
};
export type ErrorResendOptions = {
    /**
     * Pass `(work) => ctx.waitUntil(work)` in a Cloudflare Worker. A Worker stops work that it does not know of, so
     * without this a report is not sent again there.
     */
    waitUntil?: (work: Promise<unknown>) => void;
};
/** How long to wait before the next try, or undefined to give up. `random` is from 0 to 1. */
export declare function errorResendWaitMs(resends: number, { status, retryAfter }: ErrorSendAnswer, random: number): number | undefined;
/** Holds the reports that wait for another try, in memory only. */
export declare class ErrorResender {
    private readonly waiting;
    /**
     * Takes over a report after its first try, and returns at once. False means that it is not sent again. `send` never
     * rejects, and `isClosing` asks for a request that outlives the page.
     */
    offer(first: ErrorSendAnswer, send: (isClosing: boolean) => Promise<ErrorSendAnswer>, { waitUntil }?: ErrorResendOptions): boolean;
    private run;
    private remove;
    private readonly onPageHide;
}
/** One for all clients, so that many clients do not hold more reports than one does. */
export declare const errorResender: ErrorResender;
