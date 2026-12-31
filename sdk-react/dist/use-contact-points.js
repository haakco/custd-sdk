import { useMutation, useQuery, useQueryClient, } from "@tanstack/react-query";
export const CUSTD_CONTACT_POINTS_QUERY_KEY = ["custd", "contact-points"];
const EMPTY_EMAILS = [];
const EMPTY_PHONES = [];
function requireClient(client) {
    if (!client)
        throw new Error("custd: current app profile client is required");
    return client;
}
/**
 * Reads and mutates the signed-in application user's linked email and phone contact points via React Query.
 * Nothing is fetched until `client` is provided, so pass `null` while signed out.
 */
export function useContactPoints(client, options = {}) {
    const { queryKey = CUSTD_CONTACT_POINTS_QUERY_KEY, ...queryOptions } = options;
    const queryClient = useQueryClient();
    const invalidate = () => queryClient.invalidateQueries({ queryKey });
    const query = useQuery({
        ...queryOptions,
        queryKey,
        enabled: client != null,
        queryFn: () => requireClient(client).listContacts(),
    });
    const addEmail = useMutation({
        mutationFn: (request) => requireClient(client).addEmail(request),
        onSuccess: invalidate,
    });
    const removeEmail = useMutation({
        mutationFn: (linkId) => requireClient(client).removeEmail(linkId),
        onSuccess: (updated) => {
            queryClient.setQueryData(queryKey, updated);
        },
    });
    const promoteEmail = useMutation({
        mutationFn: (linkId) => requireClient(client).promoteEmail(linkId),
        onSuccess: invalidate,
    });
    const startEmailVerification = useMutation({
        mutationFn: (linkId) => requireClient(client).startEmailVerification(linkId),
    });
    const confirmEmailVerification = useMutation({
        mutationFn: ({ linkId, code }) => {
            const body = { code };
            return requireClient(client).confirmEmailVerification(linkId, body);
        },
        onSuccess: invalidate,
    });
    const addPhone = useMutation({
        mutationFn: (request) => requireClient(client).addPhone(request),
        onSuccess: invalidate,
    });
    const removePhone = useMutation({
        mutationFn: (linkId) => requireClient(client).removePhone(linkId),
        onSuccess: (updated) => {
            queryClient.setQueryData(queryKey, updated);
        },
    });
    const promotePhone = useMutation({
        mutationFn: (linkId) => requireClient(client).promotePhone(linkId),
        onSuccess: invalidate,
    });
    const startPhoneVerification = useMutation({
        mutationFn: (linkId) => requireClient(client).startPhoneVerification(linkId),
    });
    const confirmPhoneVerification = useMutation({
        mutationFn: ({ linkId, code }) => {
            const body = { code };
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
