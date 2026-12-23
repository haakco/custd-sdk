import { type ApiRequester, type RequestOptions } from "./request.js";
/** Superuser. */
export type Superuser = {
    userUuid: string;
    email: string;
    since: string;
};
/** Superuser list response. */
export type SuperuserList = {
    superusers: Superuser[];
};
/** Platform superusers. */
export declare class SuperuserAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List the platform superusers. */
    list(options?: RequestOptions): Promise<SuperuserList>;
    /**
     * Make a person a superuser.
     * @param userUuid The person's user UUID.
     */
    grant(userUuid: string, options?: RequestOptions): Promise<SuperuserList>;
    /**
     * Remove a person's superuser role.
     * @param userUuid The person's user UUID.
     */
    remove(userUuid: string, options?: RequestOptions): Promise<SuperuserList>;
}
