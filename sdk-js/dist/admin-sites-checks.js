/** A site's write key belongs to its browser or server, so an admin answer never passes one on. */
export function withoutWriteKey(site) {
    const { writeKey: _writeKey, ...described } = site;
    return described;
}
export function withoutWriteKeys(answer) {
    return { ...answer, sites: answer.sites.map(withoutWriteKey) };
}
