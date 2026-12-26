/**
 * What a company's machine credentials (OAuth clients) may do, per feature area, for the whole
 * company and for each machine. The policy only narrows: an allowed area still needs the client's
 * own scopes, and a blocked area refuses that company's machines with a problem coded
 * `machine_access_blocked` whose `machineAccess` member names the setting.
 */
/** Problem codes of a machine access refusal; `unavailable` is a bounded retry, not a setting to change. */
export declare const MACHINE_ACCESS_PROBLEM_CODES: {
    readonly blocked: "machine_access_blocked";
    readonly unavailable: "machine_access_unavailable";
};
