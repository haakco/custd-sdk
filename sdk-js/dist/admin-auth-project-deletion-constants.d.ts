/** Why deleting an environment, a project or a linked site is refused. A deletion preview names the same codes in `refusal`. */
export declare const AUTH_PROJECT_DELETION_PROBLEM_CODES: {
    /** An environment still has a login address, so it and its project cannot be deleted. Remove the address first. */
    readonly loginAddressHeld: "login_address_held";
    /** A named site is not one the client linked to what is being deleted. Read the deletion preview again. */
    readonly linkedSiteChanged: "linked_site_changed";
    /** Cleanup of an owned provider client is still observed for the environment. Offboard the environment to finish it. */
    readonly environmentHoldsDirectoryStore: "environment_holds_directory_store";
    /** Cleanup of an owned provider client is still observed for one of the project's environments. Offboard that environment to finish it. */
    readonly projectHoldsDirectoryStore: "project_holds_directory_store";
};
/** One of the reasons a delete is refused. */
export type AuthProjectDeletionProblemCode = (typeof AUTH_PROJECT_DELETION_PROBLEM_CODES)[keyof typeof AUTH_PROJECT_DELETION_PROBLEM_CODES];
