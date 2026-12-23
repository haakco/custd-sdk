/** Adds the query values that are set to an admin route. */
export function adminPath(path, query = {}) {
    const pairs = Object.entries(query).filter(([, value]) => value);
    if (pairs.length === 0)
        return path;
    return `${path}?${pairs.map(([name, value]) => `${name}=${encodeURIComponent(value ?? "")}`).join("&")}`;
}
