// Turns a query into text without its values. contract-fixtures/trace-sql.json proves that every SDK gives the same.
/** Longer queries are cut to this before they are kept or read, so a large insert costs no memory or time. */
const maxInputBytes = 8192;
const maxCharacters = 300;
const cutMark = "...";
const inputBuffer = new Uint8Array(maxInputBytes);
/** The part of a query that is read. It is a copy, because a slice would hold the whole query in memory. */
export function boundedSql(sql) {
    if (sql.length * 3 <= maxInputBytes)
        return sql;
    const { written } = new TextEncoder().encodeInto(sql, inputBuffer);
    return new TextDecoder().decode(inputBuffer.subarray(0, written));
}
/**
 * The parts of a query that do not stay as they are. Each pattern also takes a part that never ends, because a value
 * must not stay when the text was cut in it. Only ASCII counts as white space or as part of a word.
 */
function tokenPattern(comment, name, text) {
    return new RegExp([
        `(?<space>[ \\t-\\r]+|--[^\\n]*${comment})`,
        "(?<comment>/\\*)",
        `(?<name>${name})`,
        "(?<![\\w$])\\$(?<tag>(?:[a-zA-Z_]\\w*)?)\\$.*?(?:\\$\\k<tag>\\$|$)",
        "(?<!\\w)[eE]'(?:[^'\\\\]|\\\\.|'')*(?:'|\\\\?$)",
        `(?:(?<!\\w)(?:[nNbBxX]|[uU]&))?${text}`,
        "(?<!\\w)[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}(?!\\w)",
        "(?<![\\w$])(?:\\$\\d+|(?<!:):[a-zA-Z_]\\w*|%(?:\\(\\w+\\))?[sS]\\b)",
        "(?<![\\w$])\\.?\\d(?:[\\w.]|(?<=[eE])[+-])*",
    ].join("|"), "gs");
}
// A quoted name that never ends is a value to be safe, and `(?!")` keeps the pattern from ending it at a doubled quote.
const standard = tokenPattern("", `"(?:[^"]|"")*"(?!")`, `(?:'(?:[^']|'')*(?:'|$)|".*)`);
// MySQL differs: \ escapes, " starts a string and # starts a comment.
const mySql = tokenPattern("|#[^\\n]*", "`[^`]*`", `(?:'(?:[^'\\\\]|\\\\.|'')*(?:'|\\\\?$)|"(?:[^"\\\\]|\\\\.|"")*(?:"|\\\\?$)|\`.*)`);
const patterns = new Map([
    ["postgresql", standard],
    ["sqlite", standard],
    ["microsoft.sql_server", standard],
    ["mysql", mySql],
    ["mariadb", mySql],
]);
/** Where the comment ends whose text starts at `from`. Comments can hold comments. */
function commentEnd(sql, from) {
    const mark = /\/\*|\*\//gu;
    mark.lastIndex = from;
    for (let depth = 1; depth > 0;) {
        const found = mark.exec(sql);
        if (!found)
            return sql.length;
        depth += found[0] === "/*" ? 1 : -1;
    }
    return mark.lastIndex;
}
/** Empty for a system whose quoting is not known, because a guess could leave a value in the text. */
export function sqlWithoutValues(system, sql) {
    const pattern = patterns.get(system);
    if (!pattern)
        return "";
    const input = boundedSql(sql);
    let text = "";
    let at = 0;
    let spaceEnd = -1;
    pattern.lastIndex = 0;
    for (let token = pattern.exec(input); token; token = pattern.exec(input)) {
        text += input.slice(at, token.index);
        const { space, comment, name } = token.groups ?? {};
        if (comment)
            pattern.lastIndex = commentEnd(input, pattern.lastIndex);
        at = pattern.lastIndex;
        if (space || comment) {
            if (spaceEnd !== token.index)
                text += " ";
            spaceEnd = at;
        }
        else {
            text += name ?? "?";
        }
    }
    text += input.slice(at);
    return cut(text.replace(/\bin ?\( ?\?(?: ?, ?\?)* ?\)/giu, "IN (?)").trim());
}
function cut(text) {
    const characters = Array.from(text.replace(/[\uD800-\uDFFF]/gu, "\uFFFD"));
    return characters.length <= maxCharacters
        ? characters.join("")
        : characters.slice(0, maxCharacters - cutMark.length).join("") + cutMark;
}
