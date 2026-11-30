import { type CurrentAppProfile } from "@haakco/custd-sdk/browser";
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
/** The display name, else given and family name; the contact email; the photo Custd or the provider holds. */
export declare function currentAppProfileIdentity(profile: CurrentAppProfile): CurrentAppProfileIdentity;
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
 * The signed-in member's avatar button. It opens a panel with their name and email, account settings
 * and sign out. Import `@haakco/custd-react/account-menu.css` for the default layout, or style the
 * `data-custd-account-*` attributes yourself.
 */
export declare function CustdAccountMenu({ issuer, apiBaseUrl, accessToken, returnPath, idToken, onSignOut, signInAgainHref, className, }: CustdAccountMenuProps): import("react").JSX.Element;
