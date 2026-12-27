<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use Composer\Autoload\ClassLoader;
use HaakCo\Custd\App\AppDiscoveryNativeSignIn;
use HaakCo\Custd\Auth\FileNativeTokenStore;
use HaakCo\Custd\Auth\MemoryNativeTokenStore;
use HaakCo\Custd\Auth\NativeSignIn;
use HaakCo\Custd\Auth\NativeStoredTokens;
use HaakCo\Custd\Auth\NativeTokenStore;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** Native sign-in when sessions and processes share one stored login. */
final class NativeSignInReliabilityTest extends TestCase
{
    private const ACCOUNT = 'native-client-1';

    private string $path;

    protected function setUp(): void
    {
        $this->path = sys_get_temp_dir() . '/custd-native-test-' . bin2hex(random_bytes(8)) . '/tokens.json';
    }

    protected function tearDown(): void
    {
        $dir = dirname($this->path);
        if (is_dir($dir)) {
            chmod($dir, 0700);
            foreach (glob($dir . '/*') ?: [] as $file) {
                unlink($file);
            }
            rmdir($dir);
        }
    }

    /** @param callable(): void $onRequest Runs while the token request is in flight. */
    private function session(NativeTokenStore $store, callable $onRequest): NativeSignIn
    {
        return new NativeSignIn(
            AppDiscoveryNativeSignIn::fromPayload((object) [
                'issuer' => 'https://issuer.example.com',
                'authorizationEndpoint' => 'https://issuer.example.com/oauth2/authorize',
                'tokenEndpoint' => 'https://issuer.example.com/oauth2/token',
                'endSessionEndpoint' => 'https://issuer.example.com/oauth2/logout',
                'deviceEndpoint' => 'https://issuer.example.com/oauth2/device_authorization',
                'clientId' => self::ACCOUNT,
                'audience' => 'app-native',
                'redirectUris' => ['http://localhost/callback'],
            ]),
            $store,
            static function (string $method, string $url) use ($onRequest): array {
                if (str_contains($url, 'device_authorization')) {
                    return ['status' => 200, 'body' => '{"device_code":"d","user_code":"UC","verification_uri":"v","expires_in":600}'];
                }
                $onRequest();

                return ['status' => 200, 'body' => '{"access_token":"access-1","refresh_token":"refresh-1","expires_in":3600}'];
            },
            static fn (): float => 1000.0,
        );
    }

    public function testRefreshKeepsWhatAnotherWriterStoredMeanwhile(): void
    {
        $store = new MemoryNativeTokenStore();
        $store->save(self::ACCOUNT, new NativeStoredTokens('old', 'refresh-0', 0.0));
        $other = new NativeStoredTokens('other', 'refresh-other', 4600.0);
        $entry = $this->session($store, static fn () => $store->save(self::ACCOUNT, $other));

        self::assertSame('other', $entry->accessToken());
        self::assertSame($other, $store->load(self::ACCOUNT));
    }

    public function testSignOutDuringARefreshStaysSignedOut(): void
    {
        $store = new MemoryNativeTokenStore();
        $store->save(self::ACCOUNT, new NativeStoredTokens('old', 'refresh-0', 0.0));
        $entry = $this->session($store, static fn () => $store->clear(self::ACCOUNT));

        try {
            $entry->accessToken();
            self::fail('a signed-out session has no access token');
        } catch (\RuntimeException $error) {
            self::assertStringContainsString('not signed in', $error->getMessage());
        }
        self::assertFalse($entry->isSignedIn());
    }

    public function testARefreshHoldsTheLockAndAPersonSigningInDoesNot(): void
    {
        $store = new FileNativeTokenStore($this->path);
        $store->save(self::ACCOUNT, new NativeStoredTokens('old', 'refresh-0', 0.0));
        $locked = [];
        $tryLock = function () use (&$locked): void {
            try {
                (new FileNativeTokenStore($this->path))->lockAccount(self::ACCOUNT, 0.05)();
                $locked[] = 'free';
            } catch (\RuntimeException $error) {
                self::assertStringContainsString('has not finished', $error->getMessage());
                $locked[] = 'held';
            }
        };

        self::assertSame('access-1', $this->session($store, $tryLock)->accessToken());
        self::assertSame('access-1', $this->session($store, $tryLock)->signInDevice($tryLock));
        // Held during the refresh; free while the person approves and while the token is polled.
        self::assertSame(['held', 'free', 'free'], $locked);
    }

    public function testAKilledHolderReleasesTheLock(): void
    {
        $store = new FileNativeTokenStore($this->path);
        [$child, $pipes] = $this->startChild('$release = $store->lockAccount("' . self::ACCOUNT . '"); echo "ready\n"; fgets(STDIN);');
        self::assertSame("ready\n", fgets($pipes[1]));
        $problem = '';
        try {
            $store->lockAccount(self::ACCOUNT, 0.05);
        } catch (\RuntimeException $error) {
            $problem = $error->getMessage();
        }
        self::assertStringContainsString('has not finished', $problem);
        proc_terminate($child, 9);
        proc_close($child);

        $store->lockAccount(self::ACCOUNT, 5.0)();
    }

    public function testAReadDuringAWriteNeverLooksSignedOut(): void
    {
        $store = new FileNativeTokenStore($this->path);
        $store->save(self::ACCOUNT, new NativeStoredTokens(str_repeat('t', 4096), 'refresh', 4600.0));
        [$child, $pipes] = $this->startChild(
            'echo "ready\n"; $t = new HaakCo\Custd\Auth\NativeStoredTokens(str_repeat("p", 4096), "", 0.0); '
            . 'for ($end = microtime(true) + 1; microtime(true) < $end;) { $store->save("other", $t); $store->clear("other"); }'
        );
        self::assertSame("ready\n", fgets($pipes[1]));
        $missing = 0;
        while (proc_get_status($child)['running']) {
            $missing += $store->load(self::ACCOUNT) === null ? 1 : 0;
        }
        proc_close($child);

        self::assertSame(0, $missing);
        self::assertSame(0600, fileperms($this->path) & 0777);
        self::assertSame([], glob($this->path . '*.tmp'));
    }

    /** @return iterable<string, array{string, ?NativeStoredTokens}> */
    public static function storedCredentials(): iterable
    {
        $fixture = json_decode((string) file_get_contents(__DIR__ . '/../../contract-fixtures/native-credential.json'), true);
        foreach (['readable' => 'rt-1', 'readableWithoutRefresh' => ''] as $group => $refreshToken) {
            foreach ($fixture[$group] as $name => $encoded) {
                yield "$group $name" => [$encoded, new NativeStoredTokens('at-1', $refreshToken, 1766780000.0)];
            }
        }
        foreach ($fixture['unreadable'] as $encoded) {
            yield "unreadable $encoded" => [$encoded, null];
        }
    }

    #[DataProvider('storedCredentials')]
    public function testStoredCredentialFormatIsSharedByEverySdk(string $encoded, ?NativeStoredTokens $want): void
    {
        mkdir(dirname($this->path), 0700);
        $entry = json_decode($encoded, true) === null ? '"damaged"' : $encoded;
        file_put_contents($this->path, '{"' . self::ACCOUNT . '":' . $entry . '}');
        $store = new FileNativeTokenStore($this->path);

        self::assertEquals($want, $store->load(self::ACCOUNT));
        if ($want !== null) {
            $store->save(self::ACCOUNT, $want);
            $stored = json_decode((string) file_get_contents($this->path), true)[self::ACCOUNT];
            self::assertSame(1766780000, $stored['expiresAt']);
            self::assertSame($want->refreshToken !== '', array_key_exists('refreshToken', $stored));
        }
    }

    public function testSaveAndClearWorkOnAFileInAReadOnlyDirectory(): void
    {
        $dir = dirname($this->path);
        mkdir($dir, 0700);
        file_put_contents($this->path, '{}');
        chmod($this->path, 0600);
        chmod($dir, 0500);
        try {
            $store = new FileNativeTokenStore($this->path);
            $tokens = new NativeStoredTokens('at-docker', 'rt-docker', 4600.0);
            $store->save(self::ACCOUNT, $tokens);
            self::assertEquals($tokens, $store->load(self::ACCOUNT));
            $store->clear(self::ACCOUNT);
            self::assertNull($store->load(self::ACCOUNT));
        } finally {
            chmod($dir, 0700);
        }
    }

    public function testAccessTokenFailsBeforeRefreshingWhenTokenFileIsReadOnly(): void
    {
        $dir = dirname($this->path);
        mkdir($dir, 0700);
        $store = new FileNativeTokenStore($this->path);
        $store->save(self::ACCOUNT, new NativeStoredTokens('expired', 'refresh-single-use', 100.0));
        chmod($this->path, 0400);
        try {
            $httpCalls = 0;
            $entry = $this->session($store, static function () use (&$httpCalls): void {
                $httpCalls += 1;
            });

            try {
                $entry->accessToken();
                self::fail('refresh should have refused when the token file is read-only');
            } catch (\RuntimeException $error) {
                self::assertStringContainsString('cannot write the token store', $error->getMessage());
            }

            self::assertSame(0, $httpCalls);
            self::assertSame('refresh-single-use', $store->load(self::ACCOUNT)?->refreshToken);
        } finally {
            chmod($this->path, 0600);
        }
    }

    public function testAccessTokenFailsBeforeRefreshingOnReadOnlySingleFileMountInReadOnlyDir(): void
    {
        $dir = dirname($this->path);
        mkdir($dir, 0700);
        $store = new FileNativeTokenStore($this->path);
        $store->save(self::ACCOUNT, new NativeStoredTokens('expired', 'refresh-single-use', 100.0));
        chmod($this->path, 0400);
        chmod($dir, 0500);
        try {
            $httpCalls = 0;
            $entry = $this->session($store, static function () use (&$httpCalls): void {
                $httpCalls += 1;
            });

            try {
                $entry->accessToken();
                self::fail('refresh should have refused on a read-only single-file mount in a read-only dir');
            } catch (\RuntimeException $error) {
                self::assertStringContainsString('cannot write the token store', $error->getMessage());
            }

            self::assertSame(0, $httpCalls);
            self::assertSame('refresh-single-use', $store->load(self::ACCOUNT)?->refreshToken);
        } finally {
            chmod($dir, 0700);
            chmod($this->path, 0600);
        }
    }

    /** @return array{resource, array<int, resource>} */
    private function startChild(string $code): array
    {
        $autoload = dirname((string) (new \ReflectionClass(ClassLoader::class))->getFileName(), 2) . '/autoload.php';
        $setup = 'require ' . var_export($autoload, true) . '; '
            . '$store = new HaakCo\Custd\Auth\FileNativeTokenStore(' . var_export($this->path, true) . '); ';
        $child = proc_open([PHP_BINARY, '-r', $setup . $code], [['pipe', 'r'], ['pipe', 'w']], $pipes);
        self::assertIsResource($child);

        return [$child, $pipes];
    }
}
