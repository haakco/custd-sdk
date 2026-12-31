import type {
  AddContactEmailRequest,
  AddContactPhoneRequest,
  ConfirmContactVerificationRequest,
  ContactEmailPoint,
  ContactPhonePoint,
  ContactPointList,
  ContactVerificationChallengeResponse,
  CurrentAppProfileClient,
} from "@haakco/custd-sdk/browser";
import {
  type QueryKey,
  type UseMutationResult,
  type UseQueryOptions,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export const CUSTD_CONTACT_POINTS_QUERY_KEY = ["custd", "contact-points"] as const;

export type UseContactPointsOptions = Omit<
  UseQueryOptions<ContactPointList, Error, ContactPointList, QueryKey>,
  "queryKey" | "queryFn" | "enabled"
> & {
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

const EMPTY_EMAILS: ContactEmailPoint[] = [];
const EMPTY_PHONES: ContactPhonePoint[] = [];

function requireClient(client: CurrentAppProfileClient | null | undefined): CurrentAppProfileClient {
  if (!client) throw new Error("custd: current app profile client is required");
  return client;
}

/**
 * Reads and mutates the signed-in application user's linked email and phone contact points via React Query.
 * Nothing is fetched until `client` is provided, so pass `null` while signed out.
 */
export function useContactPoints(
  client: CurrentAppProfileClient | null | undefined,
  options: UseContactPointsOptions = {},
): UseContactPointsResult {
  const { queryKey = CUSTD_CONTACT_POINTS_QUERY_KEY, ...queryOptions } = options;
  const queryClient = useQueryClient();

  const invalidate = () => queryClient.invalidateQueries({ queryKey });

  const query = useQuery({
    ...queryOptions,
    queryKey,
    enabled: client != null,
    queryFn: () => requireClient(client).listContacts(),
  });

  const addEmail = useMutation<ContactEmailPoint, Error, AddContactEmailRequest>({
    mutationFn: (request) => requireClient(client).addEmail(request),
    onSuccess: invalidate,
  });

  const removeEmail = useMutation<ContactPointList, Error, string>({
    mutationFn: (linkId) => requireClient(client).removeEmail(linkId),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, updated);
    },
  });

  const promoteEmail = useMutation<ContactEmailPoint, Error, string>({
    mutationFn: (linkId) => requireClient(client).promoteEmail(linkId),
    onSuccess: invalidate,
  });

  const startEmailVerification = useMutation<ContactVerificationChallengeResponse, Error, string>({
    mutationFn: (linkId) => requireClient(client).startEmailVerification(linkId),
  });

  const confirmEmailVerification = useMutation<ContactEmailPoint, Error, ConfirmContactVerificationVariables>({
    mutationFn: ({ linkId, code }) => {
      const body: ConfirmContactVerificationRequest = { code };
      return requireClient(client).confirmEmailVerification(linkId, body);
    },
    onSuccess: invalidate,
  });

  const addPhone = useMutation<ContactPhonePoint, Error, AddContactPhoneRequest>({
    mutationFn: (request) => requireClient(client).addPhone(request),
    onSuccess: invalidate,
  });

  const removePhone = useMutation<ContactPointList, Error, string>({
    mutationFn: (linkId) => requireClient(client).removePhone(linkId),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, updated);
    },
  });

  const promotePhone = useMutation<ContactPhonePoint, Error, string>({
    mutationFn: (linkId) => requireClient(client).promotePhone(linkId),
    onSuccess: invalidate,
  });

  const startPhoneVerification = useMutation<ContactVerificationChallengeResponse, Error, string>({
    mutationFn: (linkId) => requireClient(client).startPhoneVerification(linkId),
  });

  const confirmPhoneVerification = useMutation<ContactPhonePoint, Error, ConfirmContactVerificationVariables>({
    mutationFn: ({ linkId, code }) => {
      const body: ConfirmContactVerificationRequest = { code };
      return requireClient(client).confirmPhoneVerification(linkId, body);
    },
    onSuccess: invalidate,
  });

  return {
    ...query,
    emails: query.data?.emails ?? EMPTY_EMAILS,
    phones: query.data?.phones ?? EMPTY_PHONES,
    defaultPhoneRegion: query.data?.defaultPhoneRegion,
    addEmail,
    removeEmail,
    promoteEmail,
    startEmailVerification,
    confirmEmailVerification,
    addPhone,
    removePhone,
    promotePhone,
    startPhoneVerification,
    confirmPhoneVerification,
  };
}
