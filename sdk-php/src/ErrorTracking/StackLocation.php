<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

/**
 * One place in the stack of an error: a file as PHP gives it, and the function that was running there. Its arguments are
 * never read.
 *
 * @internal
 */
final readonly class StackLocation
{
    private const MAX_LOCATIONS = 24;

    private const INCLUDES = ['include', 'include_once', 'require', 'require_once'];

    private function __construct(public string $file, public int $line, public ?string $function)
    {
    }

    /**
     * The places of an error, newest first. PHP names in each trace entry the function that was called there, so the
     * function that was running is in the next entry.
     *
     * @return list<self>
     */
    public static function of(\Throwable $error): array
    {
        $trace = $error->getTrace();
        $raisedAt = self::raisedAt($error, $trace);
        $locations = [];
        if ($raisedAt === null) {
            // An ErrorException can name another place than the one that made it, whose function is not known.
            $function = $error instanceof \ErrorException ? null : self::name($trace[0] ?? []);
            $locations[] = new self($error->getFile(), $error->getLine(), $function);
        }
        for ($index = $raisedAt ?? 0; $index < count($trace) && count($locations) < self::MAX_LOCATIONS; $index++) {
            $locations[] = new self($trace[$index]['file'] ?? '', $trace[$index]['line'] ?? 0, self::name($trace[$index + 1] ?? []));
        }

        return $locations;
    }

    /**
     * The trace entry of the place that raised the error, or null when only the error itself names it. A function of PHP
     * that raised it, and the error handler that turned a warning into an exception, come before that entry.
     *
     * @param list<array{file?: string, line?: int}> $trace
     */
    private static function raisedAt(\Throwable $error, array $trace): ?int
    {
        foreach ($trace as $index => $entry) {
            if (($entry['file'] ?? '') === $error->getFile() && ($entry['line'] ?? 0) === $error->getLine()) {
                return $index;
            }
            if (! $error instanceof \ErrorException) {
                return null;
            }
        }

        return null;
    }

    /**
     * The function with its class, as PHP writes it: App\Orders->charge. A closure has the name of the function it is
     * in, from PHP 8.4. PHP puts file paths in the names of anonymous classes and closures; they are left out.
     *
     * @param array{function?: string, class?: string, type?: string} $entry
     */
    private static function name(array $entry): ?string
    {
        $function = $entry['function'] ?? '';
        if ($function === '' || in_array($function, self::INCLUDES, true)) {
            return null;
        }
        $class = explode("\0", $entry['class'] ?? '')[0];
        if (str_contains($function, '{closure')) {
            $within = preg_match('/([A-Za-z0-9_\\\\]+(?:::[A-Za-z0-9_]+)?)\(\)/', $function, $match) === 1 ? $match[1] : '{closure}';
            $function = str_contains($within, '::') || $class === '' ? $within : $class.($entry['type'] ?? '::').$within;
        } elseif ($class !== '') {
            $function = $class.($entry['type'] ?? '::').$function;
        }

        return preg_match('/^[A-Za-z0-9_\\\\:>{}@-]{1,200}$/D', $function) === 1 ? $function : null;
    }
}
