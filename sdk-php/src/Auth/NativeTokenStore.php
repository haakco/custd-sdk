<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * NativeTokenStore is where native sign-in keeps its tokens, one entry per native client id.
 * The caller chooses the backing: {@see MemoryNativeTokenStore} for tests and embeddings that
 * own storage, {@see FileNativeTokenStore} for a permissions-tight file on the machine.
 */
interface NativeTokenStore
{
    /** The stored tokens, or null when nobody has signed in into this store. */
    public function load(string $account): ?NativeStoredTokens;

    /** Store the tokens, replacing any previous entry. */
    public function save(string $account, NativeStoredTokens $tokens): void;

    /** Remove the stored credential, if any. */
    public function clear(string $account): void;
}
