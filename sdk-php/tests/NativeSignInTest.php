<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Auth\FileNativeTokenStore;
use HaakCo\Custd\Auth\MemoryNativeTokenStore;
use HaakCo\Custd\Auth\NativeDeviceInstructions;
use HaakCo\Custd\Auth\NativeSignIn;
use HaakCo\Custd\Auth\NativeStoredTokens;
use HaakCo\Custd\Auth\NativeTokenStore;
use PHPUnit\Framework\TestCase;

final class NativeSignInTest extends TestCase
{
    private const NATIVE = [
        'issuer' => 'https://issuer.example.com',
        'authorizationEndpoint' => 'https://issuer.example.com/oauth2/authorize',
        'tokenEndpoint' => 'https://issuer.example.com/oauth2/token',
        'endSessionEndpoint' => 'https://issuer.example.com/oauth2/logout',
        'deviceEndpoint' => 'https://issuer.example.com/oauth2/device_authorization',
        'clientId' => 'native-client-1',
        'audience' => 'app-native',
        'redirectUris' => ['http://localhost/callback'],
        'customScheme' => 'donewhen',
    ];

    private const TOKEN_BODY = '{"access_token":"access-1","refresh_token":"refresh-1","expires_in":3600}';

    /**
     * @param list<array{status: int, body: string}> $devicePolls
     * @param list<array{method: string, url: string, form: array<string, mixed>}> $calls
     */
    private function fakeTransport(array &$devicePolls, array &$calls): callable
    {
        $transport = static function (string $method, string $url, mixed $body, string $bearer, array $headers) use (&$devicePolls, &$calls): array {
            parse_str(is_string($body) ? $body : '', $form);
            $calls[] = ['method' => $method, 'url' => $url, 'form' => $form];
            if (str_ends_with($url, '/.well-known/custd.json')) {
                return ['status' => 200, 'body' => (string) json_encode(['nativeSignIn' => self::NATIVE])];
            }
            if (str_contains($url, 'device_authorization')) {
                return ['status' => 200, 'body' => '{"device_code":"device-1","user_code":"ABCD-EFGH","verification_uri":"https://issuer.example.com/device","expires_in":600,"interval":1}'];
            }
            if (($form['grant_type'] ?? '') === 'refresh_token' && ($form['refresh_token'] ?? '') === 'refresh-dead') {
                return ['status' => 400, 'body' => '{"error":"invalid_grant"}'];
            }
            if (($form['grant_type'] ?? '') === 'urn:ietf:params:oauth:grant-type:device_code') {
                $next = array_shift($devicePolls);

                return is_array($next) ? $next : ['status' => 200, 'body' => self::TOKEN_BODY];
            }

            return ['status' => 200, 'body' => self::TOKEN_BODY];
        };

        return $transport;
    }

    private function session(NativeTokenStore $store, callable $transport): NativeSignIn
    {
        $now = 1000.0;

        return new NativeSignIn(
            \HaakCo\Custd\App\AppDiscoveryNativeSignIn::fromPayload((object) self::NATIVE),
            $store,
            $transport,
            static fn (): float => $now,
            static function (float $seconds): void {
            },
        );
    }

    public function testOpenReadsTheDiscoveryBlock(): void
    {
        $polls = [];
        $calls = [];
        $transport = $this->fakeTransport($polls, $calls);

        $entry = NativeSignIn::open('https://app.example.com/', new MemoryNativeTokenStore(), $transport);

        self::assertSame('native-client-1', $entry->registration->clientId);
    }

    public function testOpenWithoutNativeSignInDeclaredRefuses(): void
    {
        $transport = static fn (string $method, string $url, mixed $body, string $bearer, array $headers): array => ['status' => 200, 'body' => '{}'];

        $this->expectException(\RuntimeException::class);
        NativeSignIn::open('https://app.example.com', new MemoryNativeTokenStore(), $transport);
    }

    public function testSignInRefreshesAStoredCredentialBeforeAnyDeviceFlow(): void
    {
        $polls = [];
        $calls = [];
        $transport = $this->fakeTransport($polls, $calls);
        $store = new MemoryNativeTokenStore();
        $store->save('native-client-1', new NativeStoredTokens('old', 'refresh-0', 1.0));
        $announced = [];

        $token = $this->session($store, $transport)->signIn(static function (NativeDeviceInstructions $i) use (&$announced): void {
            $announced[] = $i;
        });

        self::assertSame('access-1', $token);
        self::assertSame([], $announced);
        self::assertSame('refresh_token', $calls[count($calls) - 1]['form']['grant_type']);
    }

    public function testDeviceFlowPollsThroughPendingUntilTheTokenLands(): void
    {
        $polls = [['status' => 400, 'body' => '{"error":"authorization_pending"}']];
        $calls = [];
        $transport = $this->fakeTransport($polls, $calls);
        $shown = [];

        $token = $this->session(new MemoryNativeTokenStore(), $transport)->signInDevice(
            static function (NativeDeviceInstructions $i) use (&$shown): void {
                $shown[] = $i;
            }
        );

        self::assertSame('access-1', $token);
        self::assertSame('ABCD-EFGH', $shown[0]->userCode);
    }

    public function testSignInWithADeadRefreshFallsBackToTheDeviceFlow(): void
    {
        $polls = [];
        $calls = [];
        $transport = $this->fakeTransport($polls, $calls);
        $store = new MemoryNativeTokenStore();
        $store->save('native-client-1', new NativeStoredTokens('old', 'refresh-dead', 1.0));

        $token = $this->session($store, $transport)->signIn(static function (NativeDeviceInstructions $i): void {
        });

        self::assertSame('access-1', $token);
    }

    public function testSignInRefusesBeforeAnnouncingWhenTheStoreCannotWrite(): void
    {
        $polls = [];
        $calls = [];
        $transport = $this->fakeTransport($polls, $calls);
        $store = new class () implements NativeTokenStore {
            public function load(string $account): ?NativeStoredTokens
            {
                return null;
            }

            public function save(string $account, NativeStoredTokens $tokens): void
            {
                throw new \RuntimeException('custd: no writable store');
            }

            public function clear(string $account): void
            {
            }
        };
        $announced = [];

        try {
            $this->session($store, $transport)->signIn(static function (NativeDeviceInstructions $i) use (&$announced): void {
                $announced[] = $i;
            });
            self::fail('sign-in should have refused');
        } catch (\RuntimeException) {
        }

        self::assertSame([], $announced);
    }

    public function testAccessTokenRefreshesOnlyNearExpiry(): void
    {
        $polls = [];
        $calls = [];
        $transport = $this->fakeTransport($polls, $calls);
        $store = new MemoryNativeTokenStore();
        $entry = $this->session($store, $transport);

        $store->save('native-client-1', new NativeStoredTokens('fresh', 'refresh-0', 4600.0));
        self::assertSame('fresh', $entry->accessToken());
        self::assertSame([], $calls);

        $store->save('native-client-1', new NativeStoredTokens('stale', 'refresh-0', 1.0));
        self::assertSame('access-1', $entry->accessToken());
        $refreshCalls = array_filter($calls, static fn (array $call): bool => ($call['form']['grant_type'] ?? '') === 'refresh_token');
        self::assertCount(1, $refreshCalls);
    }

    public function testAccessTokenPreservesStoredTokensOnNetworkError(): void
    {
        $store = new MemoryNativeTokenStore();
        $store->save('native-client-1', new NativeStoredTokens('stale', 'refresh-0', 1.0));
        $transport = static function (string $method, string $url, mixed $body, string $bearer, array $headers): array {
            throw new \RuntimeException('custd: token request failed: Connection timed out');
        };
        $entry = $this->session($store, $transport);

        try {
            $entry->accessToken();
            self::fail('network error should have been thrown');
        } catch (\RuntimeException $error) {
            self::assertStringContainsString('Connection timed out', $error->getMessage());
        }

        self::assertTrue($entry->isSignedIn());
        $loaded = $store->load('native-client-1');
        self::assertNotNull($loaded);
        self::assertSame('refresh-0', $loaded->refreshToken);
        self::assertSame('stale', $loaded->accessToken);
    }

    public function testAccessTokenAndSignInPreserveStoredTokensOn503(): void
    {
        $store = new MemoryNativeTokenStore();
        $store->save('native-client-1', new NativeStoredTokens('stale', 'refresh-0', 1.0));
        $transport = static fn (string $method, string $url, mixed $body, string $bearer, array $headers): array => [
            'status' => 503,
            'body' => '{"error":"temporarily_unavailable"}',
        ];
        $entry = $this->session($store, $transport);

        try {
            $entry->accessToken();
            self::fail('503 should have been thrown');
        } catch (\RuntimeException $error) {
            self::assertStringContainsString('HTTP 503', $error->getMessage());
        }

        $loaded = $store->load('native-client-1');
        self::assertNotNull($loaded);
        self::assertSame('refresh-0', $loaded->refreshToken);

        $announced = [];
        try {
            $entry->signIn(static function (NativeDeviceInstructions $i) use (&$announced): void {
                $announced[] = $i;
            });
            self::fail('503 during signIn refresh should have been thrown');
        } catch (\RuntimeException $error) {
            self::assertStringContainsString('HTTP 503', $error->getMessage());
        }

        self::assertSame([], $announced);
        $loadedAfterSignIn = $store->load('native-client-1');
        self::assertNotNull($loadedAfterSignIn);
        self::assertSame('refresh-0', $loadedAfterSignIn->refreshToken);
    }

    public function testAccessTokenClearsStoredTokensOnInvalidGrantWhenUnchanged(): void
    {
        $polls = [];
        $calls = [];
        $transport = $this->fakeTransport($polls, $calls);
        $store = new MemoryNativeTokenStore();
        $store->save('native-client-1', new NativeStoredTokens('stale', 'refresh-dead', 1.0));
        $entry = $this->session($store, $transport);

        try {
            $entry->accessToken();
            self::fail('invalid_grant should have been thrown');
        } catch (\RuntimeException $error) {
            self::assertStringContainsString('invalid_grant', $error->getMessage());
        }

        self::assertFalse($entry->isSignedIn());
        self::assertNull($store->load('native-client-1'));
    }

    public function testAccessTokenReturnsReloadedTokenOnInvalidGrantWhenRotatedByAnotherProcess(): void
    {
        $store = new MemoryNativeTokenStore();
        $store->save('native-client-1', new NativeStoredTokens('stale', 'refresh-dead', 1.0));
        $transport = static function (string $method, string $url, mixed $body, string $bearer, array $headers) use ($store): array {
            $store->save('native-client-1', new NativeStoredTokens('access-from-other-process', 'refresh-rotated', 4600.0));

            return ['status' => 400, 'body' => '{"error":"invalid_grant"}'];
        };
        $entry = $this->session($store, $transport);

        self::assertSame('access-from-other-process', $entry->accessToken());
        $loaded = $store->load('native-client-1');
        self::assertNotNull($loaded);
        self::assertSame('refresh-rotated', $loaded->refreshToken);
        self::assertSame('access-from-other-process', $loaded->accessToken);
    }

    public function testAccessTokenReturnsReloadedTokenOnInvalidGrantWhenAccessTokenIsNowFresh(): void
    {
        $store = new MemoryNativeTokenStore();
        $store->save('native-client-1', new NativeStoredTokens('stale', 'refresh-dead', 1.0));
        $transport = static function (string $method, string $url, mixed $body, string $bearer, array $headers) use ($store): array {
            $store->save('native-client-1', new NativeStoredTokens('fresh-access-same-refresh', 'refresh-dead', 4600.0));

            return ['status' => 400, 'body' => '{"error":"invalid_grant"}'];
        };
        $entry = $this->session($store, $transport);

        self::assertSame('fresh-access-same-refresh', $entry->accessToken());
        $loaded = $store->load('native-client-1');
        self::assertNotNull($loaded);
        self::assertSame('refresh-dead', $loaded->refreshToken);
        self::assertSame('fresh-access-same-refresh', $loaded->accessToken);
    }

    public function testSignInReturnsReloadedTokenOnInvalidGrantWhenRotatedByAnotherProcess(): void
    {
        $store = new MemoryNativeTokenStore();
        $store->save('native-client-1', new NativeStoredTokens('stale', 'refresh-dead', 1.0));
        $transport = static function (string $method, string $url, mixed $body, string $bearer, array $headers) use ($store): array {
            $store->save('native-client-1', new NativeStoredTokens('access-from-other-process', 'refresh-rotated', 4600.0));

            return ['status' => 400, 'body' => '{"error":"invalid_grant"}'];
        };
        $announced = [];
        $entry = $this->session($store, $transport);

        $token = $entry->signIn(static function (NativeDeviceInstructions $i) use (&$announced): void {
            $announced[] = $i;
        });

        self::assertSame('access-from-other-process', $token);
        self::assertSame([], $announced);
        $loaded = $store->load('native-client-1');
        self::assertNotNull($loaded);
        self::assertSame('refresh-rotated', $loaded->refreshToken);
        self::assertSame('access-from-other-process', $loaded->accessToken);
    }

    public function testSignInClearsRevokedUnexpiredCredentialAndFallsBackToDeviceFlow(): void
    {
        $polls = [];
        $calls = [];
        $transport = $this->fakeTransport($polls, $calls);
        $store = new MemoryNativeTokenStore();
        // Access token is not expiring yet (clock=1000, expiresAt=4600), but refresh token is revoked.
        $store->save('native-client-1', new NativeStoredTokens('revoked-unexpired', 'refresh-dead', 4600.0));
        $announced = [];

        $token = $this->session($store, $transport)->signIn(static function (NativeDeviceInstructions $i) use (&$announced, $store): void {
            $announced[] = $i;
            self::assertNull($store->load('native-client-1'));
        });

        self::assertSame('access-1', $token);
        self::assertCount(1, $announced);
    }

    public function testProbeStoreUsesDedicatedKeyAndNeverClobbersConcurrentLogin(): void
    {
        $inner = new MemoryNativeTokenStore();
        $saves = [];
        $clears = [];
        $concurrent = new NativeStoredTokens('concurrent-login', 'refresh-concurrent', 4600.0);
        $tracking = new class ($inner, $saves, $clears, $concurrent) implements NativeTokenStore {
            /**
             * @param list<string> $saves
             * @param list<string> $clears
             */
            public function __construct(
                private readonly MemoryNativeTokenStore $inner,
                private array &$saves,
                private array &$clears,
                private readonly NativeStoredTokens $concurrent,
            ) {
            }

            public function load(string $account): ?NativeStoredTokens
            {
                return $this->inner->load($account);
            }

            public function save(string $account, NativeStoredTokens $tokens): void
            {
                $this->saves[] = $account;
                $this->inner->save($account, $tokens);
                if ($tokens->accessToken === 'probe') {
                    $this->inner->save('native-client-1', $this->concurrent);
                }
            }

            public function clear(string $account): void
            {
                $this->clears[] = $account;
                $this->inner->clear($account);
            }
        };

        // Trigger probeStore via signInDevice failing after probe (on empty discovery/endpoint transport).
        $transport = static fn (string $method, string $url, mixed $body, string $bearer, array $headers): array => ['status' => 500, 'body' => '{}'];
        try {
            $this->session($tracking, $transport)->signInDevice(static function (NativeDeviceInstructions $i): void {
            });
            self::fail('device flow should have failed after probe');
        } catch (\RuntimeException) {
        }

        $loaded = $inner->load('native-client-1');
        self::assertNotNull($loaded);
        self::assertSame('concurrent-login', $loaded->accessToken);
        self::assertSame('refresh-concurrent', $loaded->refreshToken);
        self::assertNotContains('native-client-1', $saves);
        self::assertNotContains('native-client-1', $clears);
        self::assertNull($inner->load('native-client-1-probe'));
    }

    public function testSignOutClearsTheStoredCredential(): void
    {
        $polls = [];
        $calls = [];
        $transport = $this->fakeTransport($polls, $calls);
        $store = new MemoryNativeTokenStore();
        $store->save('native-client-1', new NativeStoredTokens('fresh', 'refresh-0', 4600.0));
        $entry = $this->session($store, $transport);

        self::assertTrue($entry->isSignedIn());
        $entry->signOut();
        self::assertFalse($entry->isSignedIn());
    }

    public function testFileStoreRoundTripsOwnerOnly(): void
    {
        $path = sys_get_temp_dir() . '/custd-native-test-' . uniqid('', true) . '/tokens.json';
        $store = new FileNativeTokenStore($path);

        self::assertNull($store->load('native-client-1'));
        $store->save('native-client-1', new NativeStoredTokens('access', 'refresh', 123.5));
        $loaded = $store->load('native-client-1');
        self::assertNotNull($loaded);
        self::assertSame('refresh', $loaded->refreshToken);
        self::assertSame(0600, fileperms($path) & 0777);

        $store->clear('native-client-1');
        self::assertNull($store->load('native-client-1'));

        array_map(unlink(...), glob(dirname($path) . '/*') ?: []);
        rmdir(dirname($path));
    }
}
