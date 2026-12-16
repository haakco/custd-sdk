<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/** MemoryNativeTokenStore keeps tokens in process memory. Explicit opt-in only: the session ends with the process. */
final class MemoryNativeTokenStore implements NativeTokenStore
{
    /** @var array<string, NativeStoredTokens> */
    private array $entries = [];

    public function load(string $account): ?NativeStoredTokens
    {
        return $this->entries[$account] ?? null;
    }

    public function save(string $account, NativeStoredTokens $tokens): void
    {
        $this->entries[$account] = $tokens;
    }

    public function clear(string $account): void
    {
        unset($this->entries[$account]);
    }
}
