import type { AddContactEmailRequest, AddContactPhoneRequest, ContactEmailPoint, ContactPhonePoint, ContactPointList, ContactVerificationChallengeResponse, CurrentAppProfileClient } from "@haakco/custd-sdk/browser";
import { type QueryKey, type UseMutationResult, type UseQueryOptions, type UseQueryResult } from "@tanstack/react-query";
export declare const CUSTD_CONTACT_POINTS_QUERY_KEY: readonly ["custd", "contact-points"];
export type UseContactPointsOptions = Omit<UseQueryOptions<ContactPointList, Error, ContactPointList, QueryKey>, "queryKey" | "queryFn" | "enabled"> & {
    /** Defaults to `CUSTD_CONTACT_POINTS_QUERY_KEY`; include the signed-in subject when switching accounts. */
    queryKey?: QueryKey;
};
export type ConfirmContactVerificationVariables = {
    linkId: string;
    code: string;
};
export type UseContactPointsResult = UseQueryResult<ContactPointList, Error> & {
    emails: ContactEmailPoint[];
    phones: ContactPhonePoint[];
    defaultPhoneRegion: string | undefined;
    addEmail: UseMutationResult<ContactEmailPoint, Error, AddContactEmailRequest>;
    removeEmail: UseMutationResult<ContactPointList, Error, string>;
    promoteEmail: UseMutationResult<ContactEmailPoint, Error, string>;
    startEmailVerification: UseMutationResult<ContactVerificationChallengeResponse, Error, string>;
    confirmEmailVerification: UseMutationResult<ContactEmailPoint, Error, ConfirmContactVerificationVariables>;
    addPhone: UseMutationResult<ContactPhonePoint, Error, AddContactPhoneRequest>;
    removePhone: UseMutationResult<ContactPointList, Error, string>;
    promotePhone: UseMutationResult<ContactPhonePoint, Error, string>;
    startPhoneVerification: UseMutationResult<ContactVerificationChallengeResponse, Error, string>;
    confirmPhoneVerification: UseMutationResult<ContactPhonePoint, Error, ConfirmContactVerificationVariables>;
};
/**
 * Reads and mutates the signed-in application user's linked email and phone contact points via React Query.
 * Nothing is fetched until `client` is provided, so pass `null` while signed out.
 */
export declare function useContactPoints(client: CurrentAppProfileClient | null | undefined, options?: UseContactPointsOptions): UseContactPointsResult;
