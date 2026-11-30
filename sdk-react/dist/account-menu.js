import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { CurrentAppProfileClient, readApplicationIdentityClaims, } from "@haakco/custd-sdk/browser";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CustdAccountMenuItem } from "./account-menu-item.js";
import { CUSTD_CURRENT_APP_PROFILE_QUERY_KEY, useCurrentAppProfile } from "./current-app-profile.js";
const IDENTITY_FIELDS = {
    displayName: "display_name",
    givenName: "given_name",
    familyName: "family_name",
    contactEmail: "contact_email",
    pictureUrl: "picture_url",
};
/** Five minutes: a name changed in account settings comes back with the next page load. */
const PROFILE_STALE_MS = 300000;
function fieldValue(profile, key) {
    const field = profile.fields.find((candidate) => candidate.fieldKey === key);
    return field?.present ? (field.value ?? "").trim() : "";
}
function httpsUrl(value) {
    if (!URL.canParse(value))
        return null;
    return new URL(value).protocol === "https:" ? value : null;
}
function initialsOf(name) {
    const words = name.split(/\s+/).filter(Boolean);
    const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
    const letters = ends.map((word) => Array.from(word ?? "")[0]?.toLocaleUpperCase() ?? "").filter(Boolean);
    return letters.length ? letters.join("") : null;
}
/** The display name, else given and family name; the contact email; the photo Custd or the provider holds. */
export function currentAppProfileIdentity(profile) {
    const fullName = [fieldValue(profile, IDENTITY_FIELDS.givenName), fieldValue(profile, IDENTITY_FIELDS.familyName)]
        .filter(Boolean)
        .join(" ");
    const name = fieldValue(profile, IDENTITY_FIELDS.displayName) || fullName || null;
    return {
        name,
        initials: name ? initialsOf(name) : null,
        email: fieldValue(profile, IDENTITY_FIELDS.contactEmail) || null,
        managedPhoto: profile.managedPhoto === true,
        pictureUrl: httpsUrl(fieldValue(profile, IDENTITY_FIELDS.pictureUrl)),
    };
}
/**
 * The profile client, or null when it refuses the API base (such as a plain-HTTP one). The menu then
 * shows no name or photo, and account settings and sign out still work.
 */
function profileClient(apiBaseUrl, accessToken) {
    if (!URL.canParse(apiBaseUrl) || new URL(apiBaseUrl).protocol !== "https:")
        return null;
    return new CurrentAppProfileClient({ apiBaseUrl, accessToken });
}
/** The sign-in email from an ID token, only when Custd marked it verified and the token can be read. */
function verifiedEmail(idToken) {
    if (!idToken)
        return null;
    try {
        const claims = readApplicationIdentityClaims(idToken);
        return claims.email_verified === true && claims.email ? claims.email : null;
    }
    catch {
        return null;
    }
}
/** The uploaded photo as an object URL, released when it changes or the menu unmounts. */
function useManagedPhotoUrl(client, issuer, identity) {
    const photo = useQuery({
        queryKey: [...CUSTD_CURRENT_APP_PROFILE_QUERY_KEY, issuer, "photo"],
        queryFn: () => {
            if (!client)
                throw new Error("custd: current app profile client is required");
            return client.readPhoto();
        },
        enabled: client != null && identity?.managedPhoto === true,
        staleTime: PROFILE_STALE_MS,
        gcTime: 0,
    });
    const [url, setUrl] = useState(null);
    useEffect(() => {
        if (!photo.data)
            return;
        const objectUrl = URL.createObjectURL(photo.data);
        setUrl(objectUrl);
        return () => {
            URL.revokeObjectURL(objectUrl);
            setUrl(null);
        };
    }, [photo.data]);
    return url;
}
/** Closes the panel on Escape (returning focus to the button), or when a press or focus lands outside it. */
function useDismissal(open, close) {
    const root = useRef(null);
    const button = useRef(null);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (event) => {
            if (event.key !== "Escape")
                return;
            close();
            button.current?.focus();
        };
        const onOutside = (event) => {
            if (!root.current?.contains(event.target))
                close();
        };
        document.addEventListener("keydown", onKey);
        document.addEventListener("pointerdown", onOutside);
        document.addEventListener("focusin", onOutside);
        return () => {
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("pointerdown", onOutside);
            document.removeEventListener("focusin", onOutside);
        };
    }, [open, close]);
    return { root, button };
}
/**
 * The signed-in member's avatar button. It opens a panel with their name and email, account settings
 * and sign out. Import `@haakco/custd-react/account-menu.css` for the default layout, or style the
 * `data-custd-account-*` attributes yourself.
 */
export function CustdAccountMenu({ issuer, apiBaseUrl, accessToken, returnPath, idToken, onSignOut, signInAgainHref, className, }) {
    const client = useMemo(() => profileClient(apiBaseUrl, accessToken), [apiBaseUrl, accessToken]);
    const profile = useCurrentAppProfile(client, {
        queryKey: [...CUSTD_CURRENT_APP_PROFILE_QUERY_KEY, issuer],
        staleTime: PROFILE_STALE_MS,
        // Dropped as soon as the menu stops showing it, so the next person to sign in never sees it.
        gcTime: 0,
    });
    const identity = profile.data ? currentAppProfileIdentity(profile.data) : undefined;
    const managedPhotoUrl = useManagedPhotoUrl(client, issuer, identity);
    const [photoFailed, setPhotoFailed] = useState(false);
    const [open, setOpen] = useState(false);
    const [settingsFailed, setSettingsFailed] = useState(false);
    const close = useMemo(() => () => setOpen(false), []);
    const { root, button } = useDismissal(open, close);
    const panelId = useId();
    const photoSrc = photoFailed ? null : (managedPhotoUrl ?? identity?.pictureUrl ?? null);
    const name = identity?.name ?? null;
    const email = useMemo(() => verifiedEmail(idToken), [idToken]) ?? identity?.email ?? null;
    return (_jsxs("div", { ref: root, className: className, "data-custd-account-menu": "", children: [_jsxs("button", { ref: button, type: "button", "data-custd-account-button": "", "aria-expanded": open, "aria-controls": panelId, onClick: () => setOpen((current) => !current), children: [photoSrc ? (_jsx("img", { "data-custd-account-avatar": "", src: photoSrc, alt: "", referrerPolicy: "no-referrer", onError: () => setPhotoFailed(true) })) : (_jsx("span", { "data-custd-account-avatar": "", "aria-hidden": "true", children: identity?.initials ?? "" })), _jsx("span", { "data-custd-account-label": "", children: name ? `Account: ${name}` : "Account" })] }), _jsxs("div", { id: panelId, "data-custd-account-panel": "", hidden: !open, children: [(name || email) && (_jsxs("p", { "data-custd-account-who": "", children: [name && _jsx("strong", { children: name }), email && _jsx("span", { children: email })] })), _jsxs("ul", { children: [_jsx("li", { children: _jsx(CustdAccountMenuItem, { issuer: issuer, accessToken: accessToken, returnPath: returnPath, onError: () => setSettingsFailed(true) }) }), _jsx("li", { children: _jsx("button", { type: "button", onClick: onSignOut, children: "Sign out" }) })] }), settingsFailed && (_jsxs("p", { role: "status", children: ["Account settings could not open.", signInAgainHref && _jsx("a", { href: signInAgainHref, children: " Sign in again" })] }))] })] }));
}
