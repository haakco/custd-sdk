/** Joining the shared pool needs the terms the company accepted; leaving it sends none. */
export declare function assertSearchPoolTerms(sent: {
    joined: boolean;
    termsVersion?: string;
}): {
    joined: boolean;
    termsVersion?: string;
};
