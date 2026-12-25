<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Auth\ApplicationPrincipal;
use HaakCo\Custd\Database\OrgDatabaseCredential;
use HaakCo\Custd\Database\OrgDatabaseInvalidKeyException;
use HaakCo\Custd\Database\OrgDatabaseRouterClosedException;
use HaakCo\Custd\Database\OrgDatabaseUnavailableException;
use HaakCo\Custd\Database\OrgDBRouter;
use HaakCo\Custd\Database\OrgDBRouterConfig;
use PHPUnit\Framework\TestCase;

final class OrgDBRouterTest extends TestCase
{
    private string $tempDir;

    protected function setUp(): void
    {
        $this->tempDir = sys_get_temp_dir() . '/custd-org-db-' . bin2hex(random_bytes(6));
        mkdir($this->tempDir, 0700, true);
    }

    protected function tearDown(): void
    {
        $this->removeTree($this->tempDir);
    }

    public function testLazyOpenCacheHitAndCrossOrgIsolation(): void
    {
        $this->writeCred($this->tempDir, 'org_a', 1, 'pw-a');
        $this->writeCred($this->tempDir, 'org_b', 1, 'pw-b');

        $opened = [];
        $closed = [];
        $mapping = ['uuid-a' => 'org_a', 'uuid-b' => 'org_b', 'uuid-c' => 'org_missing'];

        /** @var OrgDBRouter<\stdClass> $router */
        $router = new OrgDBRouter(
            new OrgDBRouterConfig(
                dir: $this->tempDir,
                refreshIntervalSeconds: 0,
                keyForOrganisation: static function (string $orgId) use ($mapping): string {
                    if (!isset($mapping[$orgId])) {
                        throw new OrgDatabaseUnavailableException('unknown org');
                    }

                    return $mapping[$orgId];
                },
            ),
            static function (OrgDatabaseCredential $cred) use (&$opened): \stdClass {
                $handle = (object) ['id' => count($opened) + 1, 'key' => $cred->key, 'version' => $cred->credentialVersion, 'closed' => false];
                $opened[] = $handle;

                return $handle;
            },
            static function (\stdClass $handle) use (&$closed): void {
                $handle->closed = true;
                $closed[] = $handle;
            },
        );

        $this->assertCount(0, $opened);
        $ha1 = $router->forOrganisation('uuid-a');
        $ha2 = $router->forOrganisation('uuid-a');
        $hb = $router->forOrganisation('uuid-b');

        $this->assertSame($ha1, $ha2);
        $this->assertNotSame($ha1, $hb);
        $this->assertSame('org_a', $ha1->key);
        $this->assertSame('org_b', $hb->key);
        $this->assertCount(2, $opened);

        try {
            $router->forOrganisation('uuid-c');
            $this->fail('Expected OrgDatabaseUnavailableException for missing org');
        } catch (OrgDatabaseUnavailableException) {
        }
        $this->assertSame($ha1, $router->forOrganisation('uuid-a'));

        $router->close();
        $this->assertTrue($ha1->closed);
        $this->assertTrue($hb->closed);
        $this->assertCount(2, $closed);
    }

    public function testRejectsInvalidKeys(): void
    {
        /** @var OrgDBRouter<\stdClass> $router */
        $router = new OrgDBRouter(
            new OrgDBRouterConfig(dir: $this->tempDir),
            static fn (OrgDatabaseCredential $cred): \stdClass => (object) ['key' => $cred->key],
        );

        $invalid = [
            '',
            '   ',
            '../etc',
            '_meta',
            'ORG_A',
            'org-a',
            'org.a',
            'org/a',
            '1org',
            "org_a\n",
            'a' . str_repeat('b', 63),
        ];
        foreach ($invalid as $key) {
            try {
                $router->forOrganisation($key);
                $this->fail("Expected OrgDatabaseInvalidKeyException for key {$key}");
            } catch (OrgDatabaseInvalidKeyException) {
                $this->addToAssertionCount(1);
            }
        }
        $router->close();
    }

    public function testAtomicSymlinkSwapAndDigestHotRotation(): void
    {
        $data1 = $this->tempDir . '/..data_1';
        $data2 = $this->tempDir . '/..data_2';
        mkdir($data1, 0700, true);
        mkdir($data2, 0700, true);
        $this->writeCred($data1, 'org_rot', 1, 'pw-v1');
        $this->writeCred($data2, 'org_rot', 2, 'pw-v2');
        symlink('..data_1', $this->tempDir . '/..data');
        symlink('..data/org_rot.json', $this->tempDir . '/org_rot.json');

        $seq = 0;
        /** @var OrgDBRouter<\stdClass> $router */
        $router = new OrgDBRouter(
            new OrgDBRouterConfig(dir: $this->tempDir, refreshIntervalSeconds: 0),
            static function (OrgDatabaseCredential $cred) use (&$seq): \stdClass {
                $seq++;

                return (object) ['id' => $seq, 'version' => $cred->credentialVersion, 'closed' => false];
            },
            static function (\stdClass $handle): void {
                $handle->closed = true;
            },
        );

        $h1 = $router->forOrganisation('org_rot');
        $this->assertSame(1, $h1->version);

        symlink('..data_2', $this->tempDir . '/..data_tmp');
        rename($this->tempDir . '/..data_tmp', $this->tempDir . '/..data');
        clearstatcache();

        $h2 = $router->forOrganisation('org_rot');
        $this->assertNotSame($h1, $h2);
        $this->assertSame(2, $h2->version);
        $this->assertTrue($h1->closed);
        $this->assertFalse($h2->closed);

        // Same version, different content digest still hot-swaps.
        $this->writeCred($data2, 'org_rot', 2, 'pw-v2-changed');
        $h3 = $router->forOrganisation('org_rot');
        $this->assertNotSame($h2, $h3);
        $this->assertTrue($h2->closed);

        $router->close();
    }

    public function testCorruptAndMissingCredentialsFailClosedWithoutSecretLeak(): void
    {
        $secretPw = 'super-secret-password-do-not-leak';
        $secretUrl = "postgres://app_org_bad:{$secretPw}@pg.internal:5432/org_bad";

        $cred = new OrgDatabaseCredential(1, 'org_bad', 'uuid', 'postgres', 'pg.internal', 5432, 'org_bad', 'app_org_bad', $secretPw, $secretUrl);
        $this->assertStringNotContainsString($secretPw, (string) $cred);
        $this->assertStringNotContainsString($secretUrl, (string) $cred);
        $debug = print_r($cred, true);
        $this->assertStringNotContainsString($secretPw, $debug);
        $this->assertStringNotContainsString($secretUrl, $debug);

        $this->writeCred($this->tempDir, 'org_bad', 1, $secretPw);
        /** @var OrgDBRouter<\stdClass> $router */
        $router = new OrgDBRouter(
            new OrgDBRouterConfig(dir: $this->tempDir, refreshIntervalSeconds: 0),
            static fn (OrgDatabaseCredential $c): \stdClass => (object) ['key' => $c->key, 'closed' => false],
            static function (\stdClass $h): void {
                $h->closed = true;
            },
        );

        $h1 = $router->forOrganisation('org_bad');
        $this->assertStringNotContainsString($secretPw, print_r($router, true));

        $badPayloads = [
            '{"schemaVersion":1,"password":"' . $secretPw . '","url":"' . $secretUrl . '"',
            json_encode(['schemaVersion' => 2, 'key' => 'org_bad', 'password' => $secretPw, 'url' => $secretUrl], JSON_THROW_ON_ERROR),
            json_encode(['schemaVersion' => 1, 'key' => 'other_org', 'password' => $secretPw, 'url' => $secretUrl], JSON_THROW_ON_ERROR),
            json_encode(['schemaVersion' => 1, 'key' => 'org_bad', 'password' => $secretPw, 'url' => ''], JSON_THROW_ON_ERROR),
        ];

        foreach ($badPayloads as $raw) {
            file_put_contents($this->tempDir . '/org_bad.json', $raw);
            try {
                $router->forOrganisation('org_bad');
                $this->fail('Expected OrgDatabaseUnavailableException');
            } catch (OrgDatabaseUnavailableException $error) {
                $this->assertStringNotContainsString($secretPw, $error->getMessage());
                $this->assertStringNotContainsString($secretUrl, $error->getMessage());
            }
        }
        $this->assertTrue($h1->closed);

        // File removal evicts immediately and fails closed.
        $this->writeCred($this->tempDir, 'org_bad', 2, $secretPw);
        $h2 = $router->forOrganisation('org_bad');
        unlink($this->tempDir . '/org_bad.json');
        try {
            $router->forOrganisation('org_bad');
            $this->fail('Expected OrgDatabaseUnavailableException after file removal');
        } catch (OrgDatabaseUnavailableException) {
            $this->assertTrue($h2->closed);
        }

        $router->close();
    }

    public function testIdleEvictionRefreshIntervalMetaForPrincipalAndClose(): void
    {
        $this->writeCred($this->tempDir, 'org_stale', 1, 'pw-stale');
        $this->writeCred($this->tempDir, 'org_active', 1, 'pw-active');
        file_put_contents($this->tempDir . '/_meta.json', json_encode([
            'schemaVersion' => 1,
            'desiredGeneration' => 7,
            'credentialRevision' => 3,
            'keys' => ['org_stale', 'org_active'],
            'digest' => 'sha256:abc',
        ], JSON_THROW_ON_ERROR));

        $now = 1760000000;
        /** @var OrgDBRouter<\stdClass> $router */
        $router = new OrgDBRouter(
            new OrgDBRouterConfig(
                dir: $this->tempDir,
                idleTtlSeconds: 300,
                refreshIntervalSeconds: 2,
                clock: static function () use (&$now): int {
                    return $now;
                },
            ),
            static fn (OrgDatabaseCredential $c): \stdClass => (object) ['key' => $c->key, 'version' => $c->credentialVersion, 'closed' => false],
            static function (\stdClass $h): void {
                $h->closed = true;
            },
        );

        $meta = $router->meta();
        $this->assertSame(1, $meta->schemaVersion);
        $this->assertSame(7, $meta->desiredGeneration);
        $this->assertSame(3, $meta->credentialRevision);
        $this->assertSame(['org_stale', 'org_active'], $meta->keys);
        $this->assertSame('sha256:abc', $meta->digest);

        $staleH = $router->forOrganisation('org_stale');
        $activeH = $router->forOrganisation('org_active');

        $this->writeCred($this->tempDir, 'org_active', 2, 'pw-active-2');
        $now += 1;
        $this->assertSame($activeH, $router->forOrganisation('org_active'));

        $now += 240;
        $activeV2 = $router->forOrganisation('org_active');
        $this->assertSame(2, $activeV2->version);
        $this->assertTrue($activeH->closed);

        $now += 120;
        $this->assertSame(1, $router->evictIdle($now));
        $this->assertTrue($staleH->closed);
        $this->assertFalse($activeV2->closed);

        $principal = new ApplicationPrincipal(
            subject: 'u1',
            environmentId: 'env1',
            organisationId: 'org_active',
            role: 'member',
            roles: ['member'],
            permissions: [],
            acr: '',
            authTime: null,
            amr: [],
            groups: [],
            expiresAt: new \DateTimeImmutable('+5 minutes', new \DateTimeZone('UTC')),
        );
        $this->assertSame($activeV2, $router->forPrincipal($principal));

        try {
            $router->forPrincipal(null);
            $this->fail('Expected OrgDatabaseUnavailableException for null principal');
        } catch (OrgDatabaseUnavailableException) {
            $this->addToAssertionCount(1);
        }

        $router->close();
        $router->close(); // idempotent
        $this->expectException(OrgDatabaseRouterClosedException::class);
        $router->forOrganisation('org_active');
    }

    private function writeCred(string $dir, string $key, int $version, string $secret): void
    {
        $payload = [
            'schemaVersion' => 1,
            'key' => $key,
            'databaseUuid' => '0198a3b2-0000-7000-8000-000000000001',
            'engine' => 'postgres',
            'host' => 'pg.internal',
            'port' => 5432,
            'database' => $key,
            'user' => 'app_' . $key,
            'password' => $secret,
            'url' => "postgres://app_{$key}:{$secret}@pg.internal:5432/{$key}?sslmode=require",
            'tlsCaPath' => '/run/hosting/ca.crt',
            'credentialVersion' => $version,
            'desiredGeneration' => $version,
        ];
        $tmp = $dir . '/.' . $key . '.json.tmp';
        file_put_contents($tmp, json_encode($payload, JSON_THROW_ON_ERROR));
        rename($tmp, $dir . '/' . $key . '.json');
    }

    private function removeTree(string $path): void
    {
        if (!file_exists($path) && !is_link($path)) {
            return;
        }
        if (is_link($path) || is_file($path)) {
            unlink($path);

            return;
        }
        $entries = scandir($path);
        if (is_array($entries)) {
            foreach ($entries as $entry) {
                if ($entry === '.' || $entry === '..') {
                    continue;
                }
                $this->removeTree($path . '/' . $entry);
            }
        }
        rmdir($path);
    }
}
