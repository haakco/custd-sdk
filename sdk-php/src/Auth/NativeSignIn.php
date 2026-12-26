<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

use HaakCo\Custd\App\AppDiscoveryNativeSignIn;
use HaakCo\Custd\Fields;

/**
 * NativeSignIn is a native sign-in session for one hosted app: its native client registration
 * plus its token store. {@see signIn()} owns the whole session: a stored refresh token is
 * exchanged first, and only when there is none does the device-code flow run (RFC 8628) —
 * PHP has no browser to loop back to, so device sign-in is the interactive path here.
 * {@see accessToken()} refreshes before expiry, and sign-out clears the stored credential.
 * Tokens live wherever the caller's {@see NativeTokenStore} keeps them; the store is required
 * because PHP has no standard OS keychain — pass {@see FileNativeTokenStore} for a machine
 * credential, or {@see MemoryNativeTokenStore} when the embedding owns storage.
 *
 * The transport receives method, URL, body, bearer and headers and returns
 * `array{status: int, body: string}`, matching the SDK's other transports; native sign-in
 * never sends a bearer. A null transport uses curl.
 */
final class NativeSignIn
{
    private const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';
    private const REFRESH_SKEW_SECONDS = 30;

    /** @var list<string> */
    private const DEFAULT_SCOPES = ['openid', 'profile', 'offline_access'];

    /** @var callable|null */
    private $transport;

    /** @var callable(): float */
    private $clock;

    /** @var callable(float): void */
    private $sleeper;

    /** @var list<string> */
    private readonly array $scopes;

    /**
     * @param callable|null $transport Receives method, URL, body, bearer and headers; returns array{status: int, body: string}.
     * @param callable|null $clock Returns the current Unix time in seconds; defaults to microtime(true).
     * @param callable|null $sleeper Waits the given seconds; defaults to usleep.
     * @param list<string>|null $scopes The scopes requested at sign-in.
     */
    public function __construct(
        public readonly AppDiscoveryNativeSignIn $registration,
        private readonly NativeTokenStore $store,
        ?callable $transport = null,
        ?callable $clock = null,
        ?callable $sleeper = null,
        ?array $scopes = null,
    ) {
        $this->transport = $transport;
        $this->clock = $clock ?? static fn (): float => microtime(true);
        $this->sleeper = $sleeper ?? static function (float $seconds): void {
            usleep((int) round($seconds * 1_000_000));
        };
        $this->scopes = $scopes ?? self::DEFAULT_SCOPES;
    }

    /**
     * Read the app's discovery document and open its native sign-in session.
     *
     * @param callable|null $transport See the constructor.
     * @param callable|null $clock See the constructor.
     * @param callable|null $sleeper See the constructor.
     */
    public static function open(
        string $appOrigin,
        NativeTokenStore $store,
        ?callable $transport = null,
        ?callable $clock = null,
        ?callable $sleeper = null,
    ): self {
        $document = self::fetchJson($transport, rtrim($appOrigin, '/') . '/.well-known/custd.json');
        $native = Fields::optionalObject($document, 'nativeSignIn');
        if ($native === null) {
            throw new \RuntimeException('custd: the app at ' . $appOrigin . ' has no native sign-in declared');
        }

        return new self(AppDiscoveryNativeSignIn::fromPayload($native), $store, $transport, $clock, $sleeper);
    }

    /**
     * Ensure a usable session exists and return the access token. A stored refresh token is
     * exchanged first; only when there is none does the device flow run, and $announce receives
     * the instructions to show the person.
     *
     * @param callable(NativeDeviceInstructions): void $announce
     */
    public function signIn(callable $announce): string
    {
        $this->probeStore();
        $stored = $this->store->load($this->account());
        if ($stored !== null && $stored->refreshToken !== '') {
            try {
                return $this->refreshOrRecover($stored);
            } catch (NativeOAuthHttpException $error) {
                if (!self::isInvalidGrant($error)) {
                    throw $error;
                }
            }
        }

        return $this->signInDevice($announce);
    }

    /**
     * Device-code sign-in (RFC 8628) for machines with no browser. $announce receives the
     * instructions to show the person: where to approve and the code to enter.
     *
     * @param callable(NativeDeviceInstructions): void $announce
     */
    public function signInDevice(callable $announce): string
    {
        $this->probeStore();
        $endpoint = $this->registration->deviceEndpoint;
        if ($endpoint === '') {
            $metadata = $this->getJson(rtrim($this->registration->issuer, '/') . '/.well-known/openid-configuration');
            $endpoint = Fields::optionalString($metadata, 'device_authorization_endpoint') ?? '';
        }
        if ($endpoint === '') {
            throw new \RuntimeException('custd: the issuer does not advertise device authorization');
        }
        $authorization = $this->postForm($endpoint, [
            'client_id' => $this->account(),
            'audience' => $this->registration->audience,
            'scope' => implode(' ', $this->scopes),
        ]);
        $announce(new NativeDeviceInstructions(
            Fields::string($authorization, 'verification_uri'),
            Fields::string($authorization, 'user_code'),
            Fields::integer($authorization, 'expires_in'),
        ));
        $interval = max(1, Fields::optionalInteger($authorization, 'interval') ?? 5);
        $deadline = $this->now() + Fields::integer($authorization, 'expires_in');
        while (true) {
            try {
                $token = $this->postForm($this->registration->tokenEndpoint, [
                    'grant_type' => self::DEVICE_GRANT,
                    'device_code' => Fields::string($authorization, 'device_code'),
                    'client_id' => $this->account(),
                ]);

                return $this->storeToken($token, '');
            } catch (\RuntimeException $error) {
                $code = self::oauthErrorCode($error);
                if ($code === 'authorization_pending') {
                    // Not approved yet; poll again after the interval.
                } elseif ($code === 'slow_down') {
                    $interval += 5;
                } elseif ($code === 'access_denied') {
                    throw new \RuntimeException('custd: device sign-in was declined', previous: $error);
                } elseif ($code === 'expired_token') {
                    throw new \RuntimeException('custd: device sign-in expired; start again with a new code', previous: $error);
                } else {
                    throw $error;
                }
            }
            if ($this->now() > $deadline) {
                throw new \RuntimeException('custd: device sign-in expired; start again with a new code');
            }
            ($this->sleeper)((float) $interval);
        }
    }

    /** The current access token, refreshed first when it is expired or about to be. */
    public function accessToken(): string
    {
        $stored = $this->store->load($this->account());
        if ($stored === null) {
            throw new \RuntimeException('custd: not signed in: call signIn first');
        }
        if (!$this->expiring($stored)) {
            return $stored->accessToken;
        }

        return $this->refreshOrRecover($stored);
    }

    /** Whether a credential is stored. It may still be expired; accessToken() refreshes it. */
    public function isSignedIn(): bool
    {
        return $this->store->load($this->account()) !== null;
    }

    /** Sign out: clear the stored credential. */
    public function signOut(): void
    {
        $this->store->clear($this->account());
    }

    private function account(): string
    {
        return $this->registration->clientId;
    }

    private function now(): float
    {
        return ($this->clock)();
    }

    private function expiring(NativeStoredTokens $stored): bool
    {
        return $this->now() + self::REFRESH_SKEW_SECONDS >= $stored->expiresAt;
    }

    private function refreshOrRecover(NativeStoredTokens $stored): string
    {
        $attemptedRefresh = $stored->refreshToken;
        try {
            return $this->refresh($attemptedRefresh);
        } catch (\Throwable $error) {
            if (!self::isInvalidGrant($error)) {
                throw $error;
            }
            $reloaded = $this->store->load($this->account());
            $recovered = $this->recoveredAccessToken($stored, $attemptedRefresh, $reloaded);
            if ($recovered !== null) {
                return $recovered;
            }
            if ($reloaded !== null && $reloaded->refreshToken === $attemptedRefresh) {
                $this->store->clear($this->account());
            }

            throw $error;
        }
    }

    private function recoveredAccessToken(
        NativeStoredTokens $attempted,
        string $attemptedRefresh,
        ?NativeStoredTokens $reloaded,
    ): ?string {
        if ($reloaded === null || $reloaded->accessToken === '') {
            return null;
        }
        if ($reloaded->refreshToken !== $attemptedRefresh) {
            return $reloaded->accessToken;
        }
        if (
            !$this->expiring($reloaded) && (
                $this->expiring($attempted)
                || $reloaded->accessToken !== $attempted->accessToken
                || $reloaded->expiresAt !== $attempted->expiresAt
            )
        ) {
            return $reloaded->accessToken;
        }

        return null;
    }

    private function refresh(string $refreshToken): string
    {
        if ($refreshToken === '') {
            throw new \RuntimeException('custd: not signed in: call signIn first');
        }
        $token = $this->postForm($this->registration->tokenEndpoint, [
            'grant_type' => 'refresh_token',
            'refresh_token' => $refreshToken,
            'client_id' => $this->account(),
        ]);

        return $this->storeToken($token, $refreshToken);
    }

    private function storeToken(\stdClass $token, string $fallbackRefreshToken): string
    {
        $stored = new NativeStoredTokens(
            Fields::string($token, 'access_token'),
            Fields::optionalString($token, 'refresh_token') ?? $fallbackRefreshToken,
            $this->now() + Fields::integer($token, 'expires_in'),
        );
        $this->store->save($this->account(), $stored);

        return $stored->accessToken;
    }

    private function probeStore(): void
    {
        // Read first, prove a write lands, then restore — probing never eats a live session.
        $previous = $this->store->load($this->account());
        $this->store->save($this->account(), new NativeStoredTokens('probe', '', 0.0));
        if ($previous !== null) {
            $this->store->save($this->account(), $previous);
        } else {
            $this->store->clear($this->account());
        }
    }

    private function getJson(string $url): \stdClass
    {
        return self::fetchJson($this->transport, $url);
    }

    /** @param callable|null $transport */
    private static function fetchJson(mixed $transport, string $url): \stdClass
    {
        [$status, $body] = self::exchangeRaw($transport, 'GET', $url, null, ['Accept' => 'application/json']);
        if ($status < 200 || $status >= 300) {
            throw self::httpError($status, $body);
        }

        return Fields::jsonObject(json_decode($body, false, flags: JSON_THROW_ON_ERROR), 'GET ' . $url . ' response');
    }

    /** @param array<string, string> $form */
    private function postForm(string $endpoint, array $form): \stdClass
    {
        [$status, $body] = self::exchangeRaw($this->transport, 'POST', $endpoint, http_build_query($form), [
            'Content-Type' => 'application/x-www-form-urlencoded',
            'Accept' => 'application/json',
        ]);
        if ($status < 200 || $status >= 300) {
            throw self::httpError($status, $body);
        }

        return Fields::jsonObject(json_decode($body, false, flags: JSON_THROW_ON_ERROR), 'POST ' . $endpoint . ' response');
    }

    private static function httpError(int $status, string $body): NativeOAuthHttpException
    {
        $oauthError = self::oauthErrorField($body);
        $text = $oauthError !== '' ? $oauthError : trim($body);

        return new NativeOAuthHttpException($status, $oauthError, 'custd: HTTP ' . $status . ': ' . $text);
    }

    private static function oauthErrorCode(\RuntimeException $error): string
    {
        if ($error instanceof NativeOAuthHttpException) {
            return $error->oauthError;
        }
        $message = $error->getMessage();
        $position = strrpos($message, ': ');

        return $position === false ? $message : substr($message, $position + 2);
    }

    private static function isInvalidGrant(\Throwable $error): bool
    {
        return $error instanceof NativeOAuthHttpException
            && $error->status >= 400
            && $error->status < 500
            && $error->oauthError === 'invalid_grant';
    }

    private static function oauthErrorField(string $body): string
    {
        $decoded = json_decode($body, true);
        if (is_array($decoded) && is_string($decoded['error'] ?? null)) {
            return trim($decoded['error']);
        }

        return '';
    }

    /**
     * @param callable|null $transport
     * @param array<string, string> $headers
     * @return array{0: int, 1: string}
     */
    private static function exchangeRaw(mixed $transport, string $method, string $url, ?string $body, array $headers): array
    {
        /** @var array{status: int, body: string} $result */
        $result = $transport !== null
            ? $transport($method, $url, $body, '', $headers)
            : self::curl($method, $url, $body, $headers);

        return [(int) $result['status'], (string) ($result['body'] ?? '')];
    }

    /**
     * @param array<string, string> $headers
     * @return array{status: int, body: string}
     */
    private static function curl(string $method, string $url, ?string $body, array $headers): array
    {
        $lines = ['Accept: application/json'];
        foreach ($headers as $name => $value) {
            if ($name !== 'Accept') {
                $lines[] = $name . ': ' . $value;
            }
        }
        $ch = curl_init($url);
        $options = [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $lines,
            CURLOPT_TIMEOUT => 30,
        ];
        if ($body !== null) {
            $options[CURLOPT_POSTFIELDS] = $body;
        }
        curl_setopt_array($ch, $options);
        $response = curl_exec($ch);
        if ($response === false) {
            throw new \RuntimeException('custd: token request failed: ' . curl_error($ch));
        }

        return [
            'status' => (int) curl_getinfo($ch, CURLINFO_HTTP_CODE),
            'body' => is_string($response) ? $response : '',
        ];
    }
}
