import {
  type CurrentAppProfile,
  CurrentAppProfileClient,
  readApplicationIdentityClaims,
} from "@haakco/custd-sdk/browser";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CustdAccountMenuItem } from "./account-menu-item.js";
import { CUSTD_CURRENT_APP_PROFILE_QUERY_KEY, useCurrentAppProfile } from "./current-app-profile.js";

/** Who the account menu shows; a value the profile does not hold stays null, never guessed. */
export type CurrentAppProfileIdentity = {
  name: string | null;
  initials: string | null;
  email: string | null;
  /** True when Custd holds an uploaded photo, read with `CurrentAppProfileClient.readPhoto`. */
  managedPhoto: boolean;
  /** A photo from the sign-in provider, kept only when it is an HTTPS URL. */
  pictureUrl: string | null;
};

const IDENTITY_FIELDS = {
  displayName: "display_name",
  givenName: "given_name",
  familyName: "family_name",
  contactEmail: "contact_email",
  pictureUrl: "picture_url",
} as const;

/** Five minutes: a name changed in account settings comes back with the next page load. */
const PROFILE_STALE_MS = 300_000;

function fieldValue(profile: CurrentAppProfile, key: string): string {
  const field = profile.fields.find((candidate) => candidate.fieldKey === key);
  return field?.present ? (field.value ?? "").trim() : "";
}

function httpsUrl(value: string): string | null {
  if (!URL.canParse(value)) return null;
  return new URL(value).protocol === "https:" ? value : null;
}

function initialsOf(name: string): string | null {
  const words = name.split(/\s+/).filter(Boolean);
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  const letters = ends.map((word) => Array.from(word ?? "")[0]?.toLocaleUpperCase() ?? "").filter(Boolean);
  return letters.length ? letters.join("") : null;
}

/** The display name, else given and family name; the contact email; the photo Custd or the provider holds. */
export function currentAppProfileIdentity(profile: CurrentAppProfile): CurrentAppProfileIdentity {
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

export type CustdAccountMenuProps = {
  /** The application's configured Custd issuer. */
  issuer: string;
  /** The Custd API the signed-in member's profile is read from. */
  apiBaseUrl: string;
  /** Returns the signed-in member's current application access token with the `profile` scope. */
  accessToken: () => string | Promise<string>;
  /** The page account settings links back to, such as "/mine". */
  returnPath?: string;
  /** The session's ID token; its verified `email` is shown ahead of the profile's contact email. */
  idToken?: string;
  onSignOut: () => void;
  /** Offered beside the notice when account settings cannot open, such as a sign-in-again page. */
  signInAgainHref?: string;
  className?: string;
};

/**
 * The profile client, or null when it refuses the API base (such as a plain-HTTP one). The menu then
 * shows no name or photo, and account settings and sign out still work.
 */
function profileClient(apiBaseUrl: string, accessToken: () => string | Promise<string>) {
  if (!URL.canParse(apiBaseUrl) || new URL(apiBaseUrl).protocol !== "https:") return null;
  return new CurrentAppProfileClient({ apiBaseUrl, accessToken });
}

/** The sign-in email from an ID token, only when Custd marked it verified and the token can be read. */
function verifiedEmail(idToken: string | undefined): string | null {
  if (!idToken) return null;
  try {
    const claims = readApplicationIdentityClaims(idToken);
    return claims.email_verified === true && claims.email ? claims.email : null;
  } catch {
    return null;
  }
}

/** The uploaded photo as an object URL, released when it changes or the menu unmounts. */
function useManagedPhotoUrl(
  client: CurrentAppProfileClient | null,
  issuer: string,
  identity: CurrentAppProfileIdentity | undefined,
) {
  const photo = useQuery({
    queryKey: [...CUSTD_CURRENT_APP_PROFILE_QUERY_KEY, issuer, "photo"],
    queryFn: () => {
      if (!client) throw new Error("custd: current app profile client is required");
      return client.readPhoto();
    },
    enabled: client != null && identity?.managedPhoto === true,
    staleTime: PROFILE_STALE_MS,
    gcTime: 0,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!photo.data) return;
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
function useDismissal(open: boolean, close: () => void) {
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      button.current?.focus();
    };
    const onOutside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) close();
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
export function CustdAccountMenu({
  issuer,
  apiBaseUrl,
  accessToken,
  returnPath,
  idToken,
  onSignOut,
  signInAgainHref,
  className,
}: CustdAccountMenuProps) {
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
  return (
    <div ref={root} className={className} data-custd-account-menu="">
      <button
        ref={button}
        type="button"
        data-custd-account-button=""
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
      >
        {photoSrc ? (
          <img
            data-custd-account-avatar=""
            src={photoSrc}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          <span data-custd-account-avatar="" aria-hidden="true">
            {identity?.initials ?? ""}
          </span>
        )}
        <span data-custd-account-label="">{name ? `Account: ${name}` : "Account"}</span>
      </button>
      <div id={panelId} data-custd-account-panel="" hidden={!open}>
        {(name || email) && (
          <p data-custd-account-who="">
            {name && <strong>{name}</strong>}
            {email && <span>{email}</span>}
          </p>
        )}
        <ul>
          <li>
            <CustdAccountMenuItem
              issuer={issuer}
              accessToken={accessToken}
              returnPath={returnPath}
              onError={() => setSettingsFailed(true)}
            />
          </li>
          <li>
            <button type="button" onClick={onSignOut}>
              Sign out
            </button>
          </li>
        </ul>
        {settingsFailed && (
          <p role="status">
            Account settings could not open.{signInAgainHref && <a href={signInAgainHref}> Sign in again</a>}
          </p>
        )}
      </div>
    </div>
  );
}
