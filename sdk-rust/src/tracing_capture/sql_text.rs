//! Turns a query into text without its values.

use std::sync::LazyLock;

use regex::Regex;

/// Longer queries are cut to this before they are kept or read, so a large insert costs no memory or time.
pub(super) const MAX_INPUT_BYTES: usize = 8192;
const MAX_CHARACTERS: usize = 300;
const CUT_MARK: &str = "...";

static IN_LIST: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i-u)\bin\s*\(\s*\?(?:\s*,\s*\?)*\s*\)").expect("a valid list pattern")
});

/// How a system quotes. MySQL differs: `\` escapes, `"` starts a string and `#` starts a comment.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Quoting {
    Standard,
    MySql,
}

impl Quoting {
    fn of(system: &str) -> Option<Self> {
        match system {
            "postgresql" | "sqlite" | "microsoft.sql_server" => Some(Self::Standard),
            "mysql" | "mariadb" => Some(Self::MySql),
            _ => None,
        }
    }
}

#[derive(Clone, Copy)]
enum Token {
    /// White space and comments.
    Space,
    QuotedName,
    /// Also a value that never ends, because it must not stay when the text was cut in it.
    Value,
}

/// Empty for a system whose quoting is not known, because a guess could leave a value in the text.
pub(super) fn without_values(system: &str, sql: &str) -> String {
    let Some(quoting) = Quoting::of(system) else {
        return String::new();
    };
    let bytes = cut_input(sql).as_bytes();
    let mut kept = Vec::with_capacity(bytes.len());
    let mut at = 0;
    while at < bytes.len() {
        let Some((token, length)) = token_at(bytes, at, quoting) else {
            kept.push(bytes[at]);
            at += 1;
            continue;
        };
        match token {
            Token::Space => kept.push(b' '),
            Token::QuotedName => kept.extend_from_slice(&bytes[at..at + length]),
            Token::Value => kept.push(b'?'),
        }
        at += length;
    }
    let text = String::from_utf8_lossy(&kept);
    let text = IN_LIST.replace_all(&text, "IN (?)");
    cut_output(text.trim_matches([' ', '\0']))
}

pub(super) fn cut_input(sql: &str) -> &str {
    &sql[..sql.floor_char_boundary(MAX_INPUT_BYTES)]
}

fn cut_output(text: &str) -> String {
    if text.chars().count() <= MAX_CHARACTERS {
        return text.to_owned();
    }
    let start: String = text.chars().take(MAX_CHARACTERS - CUT_MARK.len()).collect();
    start + CUT_MARK
}

fn token_at(sql: &[u8], at: usize, quoting: Quoting) -> Option<(Token, usize)> {
    let rest = &sql[at..];
    let before = at.checked_sub(1).map(|index| sql[index]);
    space(rest, quoting)
        .map(|length| (Token::Space, length))
        .or_else(|| quoted_name(rest, quoting).map(|length| (Token::QuotedName, length)))
        .or_else(|| value(rest, before, quoting).map(|length| (Token::Value, length)))
}

fn space(rest: &[u8], quoting: Quoting) -> Option<usize> {
    let mut end = 0;
    while let Some(&next) = rest.get(end) {
        let part = &rest[end..];
        end += if is_space(next) {
            1
        } else if part.starts_with(b"--") || (next == b'#' && quoting == Quoting::MySql) {
            length_while(part, |byte| byte != b'\n')
        } else if part.starts_with(b"/*") {
            block_comment(part)
        } else {
            break;
        };
    }
    (end > 0).then_some(end)
}

/// A comment can hold other comments.
fn block_comment(rest: &[u8]) -> usize {
    let (mut end, mut depth) = (2, 1);
    while depth > 0 && end < rest.len() {
        let part = &rest[end..];
        if part.starts_with(b"/*") {
            depth += 1;
            end += 2;
        } else if part.starts_with(b"*/") {
            depth -= 1;
            end += 2;
        } else {
            end += 1;
        }
    }
    end
}

fn quoted_name(rest: &[u8], quoting: Quoting) -> Option<usize> {
    let quote = match quoting {
        Quoting::Standard => b'"',
        Quoting::MySql => b'`',
    };
    if rest.first() != Some(&quote) {
        return None;
    }
    let mut end = 1;
    loop {
        end += length_while(&rest[end..], |byte| byte != quote) + 1;
        if end > rest.len() {
            return None;
        }
        if quoting == Quoting::MySql || rest.get(end) != Some(&quote) {
            return Some(end);
        }
        end += 1;
    }
}

fn value(rest: &[u8], before: Option<u8>, quoting: Quoting) -> Option<usize> {
    let starts_word = !before.is_some_and(is_word);
    if !starts_word {
        return string(rest, 0, quoting);
    }
    let starts_name = before != Some(b'$');
    starts_name
        .then(|| dollar_quote(rest))
        .flatten()
        .or_else(|| escape_string(rest))
        .or_else(|| string(rest, string_prefix(rest), quoting))
        .or_else(|| string(rest, 0, quoting))
        .or_else(|| uuid(rest))
        .or_else(|| {
            starts_name
                .then(|| placeholder(rest, before).or_else(|| number(rest)))
                .flatten()
        })
}

/// PostgreSQL's `$tag$text$tag$`.
fn dollar_quote(rest: &[u8]) -> Option<usize> {
    let after = rest.strip_prefix(b"$")?;
    let mark_length = identifier(after) + 2;
    if rest.get(mark_length - 1) != Some(&b'$') {
        return None;
    }
    let (mark, text) = rest.split_at(mark_length);
    let end = text
        .windows(mark_length)
        .position(|window| window == mark)
        .map_or(rest.len(), |start| start + 2 * mark_length);
    Some(end)
}

/// PostgreSQL's `E'text'`.
fn escape_string(rest: &[u8]) -> Option<usize> {
    let is_escape_string = matches!(rest, [b'e' | b'E', b'\'', ..]);
    is_escape_string.then(|| quoted(rest, 1, Quoting::MySql))
}

/// The length of the `N`, `B`, `X` or `U&` that a string can start with.
fn string_prefix(rest: &[u8]) -> usize {
    match rest {
        [b'n' | b'N' | b'b' | b'B' | b'x' | b'X', ..] => 1,
        [b'u' | b'U', b'&', ..] => 2,
        _ => 0,
    }
}

fn string(rest: &[u8], start: usize, quoting: Quoting) -> Option<usize> {
    match (rest.get(start)?, quoting) {
        (b'\'', _) | (b'"', Quoting::MySql) => Some(quoted(rest, start, quoting)),
        // A name that never ends.
        (b'"', Quoting::Standard) | (b'`', Quoting::MySql) => Some(rest.len()),
        _ => None,
    }
}

/// The end of the text whose opening quote is at `start`. A doubled quote does not end it.
fn quoted(rest: &[u8], start: usize, quoting: Quoting) -> usize {
    let quote = rest[start];
    let mut end = start + 1;
    while let Some(&next) = rest.get(end) {
        if next == b'\\' && quoting == Quoting::MySql {
            end += 2;
        } else if next != quote {
            end += 1;
        } else if rest.get(end + 1) == Some(&quote) {
            end += 2;
        } else {
            return end + 1;
        }
    }
    rest.len()
}

fn uuid(rest: &[u8]) -> Option<usize> {
    const LENGTH: usize = 36;
    let is_uuid = rest.get(..LENGTH)?.iter().enumerate().all(|(index, byte)| {
        if matches!(index, 8 | 13 | 18 | 23) {
            *byte == b'-'
        } else {
            byte.is_ascii_hexdigit()
        }
    });
    let ends_word = !rest.get(LENGTH).copied().is_some_and(is_word);
    (is_uuid && ends_word).then_some(LENGTH)
}

/// `$1`, `:name`, `%s` and `%(name)s`.
fn placeholder(rest: &[u8], before: Option<u8>) -> Option<usize> {
    let after = rest.get(1..)?;
    let length = match rest[0] {
        b'$' => length_while(after, |byte| byte.is_ascii_digit()),
        b':' if before != Some(b':') => identifier(after),
        b'%' => python_placeholder(after)?,
        _ => 0,
    };
    (length > 0).then_some(length + 1)
}

fn python_placeholder(after: &[u8]) -> Option<usize> {
    let name = match after.strip_prefix(b"(") {
        Some(named) => {
            let length = length_while(named, is_word);
            if length == 0 || named.get(length) != Some(&b')') {
                return None;
            }
            length + 2
        }
        None => 0,
    };
    let is_text = matches!(after.get(name), Some(b's' | b'S'));
    let ends_word = !after.get(name + 1).copied().is_some_and(is_word);
    (is_text && ends_word).then_some(name + 1)
}

fn number(rest: &[u8]) -> Option<usize> {
    let digit = usize::from(rest.first() == Some(&b'.'));
    if !rest.get(digit)?.is_ascii_digit() {
        return None;
    }
    let mut end = digit + 1;
    while let Some(&next) = rest.get(end) {
        let is_exponent_sign = matches!(next, b'+' | b'-') && matches!(rest[end - 1], b'e' | b'E');
        if !is_word(next) && next != b'.' && !is_exponent_sign {
            break;
        }
        end += 1;
    }
    Some(end)
}

/// The length of the name that `rest` starts with, 0 when it starts with none.
fn identifier(rest: &[u8]) -> usize {
    if rest.first().is_none_or(u8::is_ascii_digit) {
        return 0;
    }
    length_while(rest, is_word)
}

fn length_while(rest: &[u8], is_part: impl Fn(u8) -> bool) -> usize {
    rest.iter()
        .position(|byte| !is_part(*byte))
        .unwrap_or(rest.len())
}

fn is_word(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

fn is_space(byte: u8) -> bool {
    byte.is_ascii_whitespace() || byte == b'\x0b'
}
