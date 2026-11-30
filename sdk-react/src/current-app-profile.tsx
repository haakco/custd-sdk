import type { CurrentAppProfile, CurrentAppProfileClient } from "@haakco/custd-sdk/browser";
import { type QueryKey, type UseQueryOptions, type UseQueryResult, useQuery } from "@tanstack/react-query";

export const CUSTD_CURRENT_APP_PROFILE_QUERY_KEY = ["custd", "current-app-profile"] as const;

export type UseCurrentAppProfileOptions = Omit<
  UseQueryOptions<CurrentAppProfile, Error, CurrentAppProfile, QueryKey>,
  "queryKey" | "queryFn" | "enabled"
> & {
  /** Defaults to `CUSTD_CURRENT_APP_PROFILE_QUERY_KEY`; add the signed-in subject when people can switch. */
  queryKey?: QueryKey;
};

/**
 * The signed-in member's own profile through React Query. Nothing is read until `client` is set, so
 * pass `null` while signed out. Invalidate the query key after an update to read the saved values.
 */
export function useCurrentAppProfile(
  client: CurrentAppProfileClient | null | undefined,
  options: UseCurrentAppProfileOptions = {},
): UseQueryResult<CurrentAppProfile, Error> {
  const { queryKey = CUSTD_CURRENT_APP_PROFILE_QUERY_KEY, ...queryOptions } = options;
  return useQuery({
    ...queryOptions,
    queryKey,
    enabled: client != null,
    queryFn: () => {
      if (!client) throw new Error("custd: current app profile client is required");
      return client.read();
    },
  });
}
