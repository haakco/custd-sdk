/** Site config response. */
export type BrowserSiteConfig = {
    siteUuid: string;
    identityMode: BrowserIdentityMode;
    environment: string;
    allowedOrigins: string[];
    pageViewSchemaVersion?: string;
};
/** Site config response identity mode. */
export type BrowserIdentityMode = "cookieless" | "extended";
