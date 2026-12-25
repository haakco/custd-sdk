<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Fixtures;

/** Raises an error in each of the ways PHP builds a stack trace for. */
final class Raises
{
    public function caught(string $method): \Throwable
    {
        try {
            $this->{$method}();
        } catch (\Throwable $error) {
            return $error;
        }
        throw new \LogicException('nothing was raised');
    }

    public function own(): never
    {
        throw new \RuntimeException('private');
    }

    public function inPhp(): void
    {
        (new \SplStack())->pop();
    }

    public function warning(): void
    {
        set_error_handler(static fn (int $level, string $message, string $file, int $line): never => throw new \ErrorException($message, 0, $level, $file, $line));
        try {
            trigger_error('private', E_USER_WARNING);
        } finally {
            restore_error_handler();
        }
    }

    public function inClosure(): void
    {
        (function (): never {
            throw new \RuntimeException('private');
        })();
    }

    public function inAnonymousClass(): void
    {
        (new class () {
            public function run(): never
            {
                throw new \RuntimeException('private');
            }
        })->run();
    }
}
