<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/** Turns a query into text without its values. */
final class SqlText
{
    /** Longer queries are cut to this before they are kept or read, so a large insert costs no memory or time. */
    public const MAX_INPUT_BYTES = 8192;

    private const MAX_CHARACTERS = 300;

    private const CUT_MARK = '...';

    /** Whether each SQL system quotes as MySQL does: \ escapes, " starts a string and # starts a comment. */
    private const QUOTES_AS_MYSQL = [
        'postgresql' => false, 'sqlite' => false, 'microsoft.sql_server' => false, 'mysql' => true, 'mariadb' => true,
    ];

    /** Each pattern also takes a part that never ends, because a value must not stay when the text was cut in it. */
    private const PATTERN = <<<'REGEX'
        ~
        (?<space> (?: \s++ | --[^\n]*+ | (?<comment> /\* (?: [^*/]++ | \*(?!/) | /(?!\*) | (?&comment) )*+ (?: \*/ | \z ) ) %1$s )++ )
        | (?<name> %2$s )
        | (?<![\w$]) \$(?<tag> (?: [a-z_]\w*+ )? )\$ .*? (?: \$(?-i:\k<tag>)\$ | \z )
        | (?<!\w) e' (?: [^'\\]++ | \\. | '' )*+ (?: ' | \z | \\\z )
        | (?: (?<!\w) (?: [nbx] | u& ) )? %3$s
        | (?<!\w) [0-9a-f]{8} (?: -[0-9a-f]{4} ){3} -[0-9a-f]{12} (?!\w)
        | (?<![\w$]) (?: \$\d++ | (?<!:) :[a-z_]\w*+ | %% (?: \(\w++\) )? s\b )
        | (?<![\w$]) \.?\d (?: [\w.] | (?<=e) [+-] )*+
        ~isx
        REGEX;

    private const STANDARD_NAME = '"(?: [^"]++ | "" )*+"';

    private const STANDARD_STRING = '(?: \' (?: [^\']++ | \'\' )*+ (?: \' | \z ) | " .* )';

    private const MYSQL_NAME = '`[^`]*+`';

    private const MYSQL_STRING = '(?: \' (?: [^\'\\\\]++ | \\\\. | \'\' )*+ (?: \' | \z | \\\\\z ) | " (?: [^"\\\\]++ | \\\\. | "" )*+ (?: " | \z | \\\\\z ) | ` .* )';

    /** Empty for a system whose quoting is not known, because a guess could leave a value in the text. */
    public static function withoutValues(string $system, string $sql): string
    {
        $isMySql = self::QUOTES_AS_MYSQL[$system] ?? null;
        if ($isMySql === null) {
            return '';
        }
        $pattern = $isMySql
            ? sprintf(self::PATTERN, '| \#[^\n]*+', self::MYSQL_NAME, self::MYSQL_STRING)
            : sprintf(self::PATTERN, '', self::STANDARD_NAME, self::STANDARD_STRING);
        // A failed pattern gives no text rather than one with values in it.
        $text = preg_replace_callback($pattern, static fn (array $match): string => match (true) {
            ($match['space'] ?? '') !== '' => ' ',
            ($match['name'] ?? '') !== '' => $match['name'],
            default => '?',
        }, substr($sql, 0, self::MAX_INPUT_BYTES)) ?? '';
        $text = preg_replace('/\bin\s*\(\s*\?(?:\s*,\s*\?)*+\s*\)/i', 'IN (?)', $text) ?? '';

        return self::cut(trim($text));
    }

    private static function cut(string $text): string
    {
        // A character is its first byte and the UTF-8 continuation bytes after it.
        $characters = static fn (int $count): string => '/^(?:[^\x80-\xBF][\x80-\xBF]*+){'.$count.'}/';
        if (preg_match($characters(self::MAX_CHARACTERS + 1), $text) !== 1) {
            return $text;
        }
        preg_match($characters(self::MAX_CHARACTERS - strlen(self::CUT_MARK)), $text, $start);

        return $start[0].self::CUT_MARK;
    }
}
