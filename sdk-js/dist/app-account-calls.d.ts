import { type ApiRequester, type RequestOptions } from "./request.js";
import type { ApplicationProfileAddress, CurrentAppProfileUpdate } from "./shared-types.js";
/** Current application profile. */
export type CurrentAppProfile = {
    fields: CurrentAppProfileField[];
    phoneNumberVerified: boolean;
    address?: ApplicationProfileAddress;
    managedPhoto?: boolean;
};
/** Field. */
export type CurrentAppProfileField = {
    fieldKey: string;
    present: boolean;
    initialized: boolean;
    required: boolean;
    editableBy: string;
    editable: boolean;
    value?: string;
};
/** The signed-in application user's own profile and photo. */
export declare class CurrentAppProfileCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Initialize absent profile names. */
    initialize(body: CurrentAppProfileUpdate, options?: RequestOptions): Promise<CurrentAppProfile>;
    /** Read the signed-in application profile. */
    read(options?: RequestOptions): Promise<CurrentAppProfile>;
    /** Edit the signed-in application's profile names. */
    update(body: CurrentAppProfileUpdate, options?: RequestOptions): Promise<CurrentAppProfile>;
    /** Remove the signed-in user's photo. */
    removePhoto(options?: RequestOptions): Promise<CurrentAppProfile>;
}
