/**
 * The link customers open, on the Custd panel origin (https://custd.com in production). The key
 * stays in the fragment, so it is never sent to a server or written to an access log.
 */
export function siteStatusPagePublicUrl(panelOrigin, publication) {
    return `${panelOrigin.replace(/\/+$/, "")}/status-page#${publication.publicKey}`;
}
