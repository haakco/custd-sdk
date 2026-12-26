import { jsx as _jsx } from "react/jsx-runtime";
import { SIGN_IN_STATUSES, } from "@haakco/custd-sdk";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useSyncExternalStore, } from "react";
const SessionContext = createContext(null);
/** Restores the session on mount (completing a sign-in redirect) and shares the client. */
export function CustdSessionProvider({ client, children, onSignInComplete }) {
    const onComplete = useRef(onSignInComplete);
    onComplete.current = onSignInComplete;
    useEffect(() => {
        let active = true;
        void client.restore().then((result) => {
            if (!active || result.returnTo === undefined)
                return;
            (onComplete.current ?? replaceUrl)(result.returnTo);
        });
        return () => {
            active = false;
        };
    }, [client]);
    return _jsx(SessionContext.Provider, { value: client, children: children });
}
const EMPTY_SUBSCRIBE = () => () => undefined;
const NULL_STATE = () => null;
export function useCustdSession() {
    const session = useOptionalCustdSession();
    if (!session)
        throw new Error("custd: useCustdSession must be used inside CustdSessionProvider");
    return session;
}
/** The active browser sign-in session, or null outside `CustdSessionProvider`. */
export function useOptionalCustdSession() {
    const client = useContext(SessionContext);
    const subscribe = useCallback((listener) => (client ? client.subscribe(listener) : EMPTY_SUBSCRIBE()), [client]);
    const getState = useCallback(() => (client ? client.getState() : NULL_STATE()), [client]);
    const state = useSyncExternalStore(subscribe, getState, getState);
    return useMemo(() => (client && state ? toSession(client, state) : null), [client, state]);
}
function toSession(client, state) {
    return {
        status: state.status,
        session: state.status === SIGN_IN_STATUSES.signedIn ? state.session : null,
        error: state.status === SIGN_IN_STATUSES.error ? state.error : null,
        // A failed start is already published as the error state.
        signIn: (options) => client.signIn(options).catch(() => undefined),
        signOut: (options) => client.signOut(options),
    };
}
function replaceUrl(returnTo) {
    window.history.replaceState(null, "", returnTo);
}
