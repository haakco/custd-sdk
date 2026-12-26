<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * NativeTokenLocker is a {@see NativeTokenStore} whose logins other processes can reach.
 * {@see NativeSignIn} holds the lock while it reads the login, exchanges its refresh token and
 * saves the answer, so no other session does the same at that moment.
 */
interface NativeTokenLocker
{
    /**
     * Wait at most $waitSeconds for the account's lock and return the function that releases it.
     * The lock must not outlive a process that dies.
     *
     * @return \Closure(): void
     */
    public function lockAccount(string $account, float $waitSeconds = 60.0): \Closure;
}
