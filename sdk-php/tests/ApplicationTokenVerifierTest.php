<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Auth\ApplicationTokenKeysUnavailableException;
use HaakCo\Custd\Auth\ApplicationTokenRefusedException;
use HaakCo\Custd\Auth\ApplicationTokenVerifier;
use HaakCo\Custd\Auth\ApplicationTokenVerifierConfig;
use HaakCo\Custd\Testing\FakeCustd;
use HaakCo\Custd\Testing\FakeCustdConfig;
use HaakCo\Custd\Testing\FakeTokenOptions;
use PHPUnit\Framework\TestCase;

final class ApplicationTokenVerifierTest extends TestCase
{
    private const TEST_ENV = '01a104c3-fd1a-7f1e-8cf4-442b200c62dc';
    private const TEST_OTHER_ENV = '01a104c3-fd1a-7f2e-9c54-5d3b4a1c9f10';
    private const TEST_AUDIENCE = 'meridian-api';
    private const TEST_PRINCIPAL = '0190f1a2-0000-7000-8000-000000000001';
    private const TEST_ORG = '0190f1a2-0000-7000-8000-0000000000bb';

    public function testAcceptsValidTokenAndExtractsPrincipalClaims(): void
    {
        $now = 1760000000;
        $authAt = $now - 300;
        $fake = new FakeCustd(new FakeCustdConfig(
            issuer: 'https://login.custd.test',
            environmentId: self::TEST_ENV,
            audience: self::TEST_AUDIENCE,
        ));
        $verifier = new ApplicationTokenVerifier(new ApplicationTokenVerifierConfig(
            issuer: 'https://login.custd.test/',
            audience: self::TEST_AUDIENCE,
            environmentId: self::TEST_ENV,
            jwksHttpClient: $fake->jwksHttpClient(),
            clock: static function () use (&$now): int {
                return $now;
            },
        ));

        $token = $fake->mintToken(new FakeTokenOptions(
            subject: self::TEST_PRINCIPAL,
            organisationId: self::TEST_ORG,
            role: 'clinician',
            roles: ['clinician', 'supervisor'],
            permissions: ['records:read', 'records:write'],
            environmentId: strtoupper(self::TEST_ENV),
            issuer: 'https://login.custd.test/',
            acr: 'aal2',
            amr: ['pwd', 'totp'],
            authTime: $authAt,
            now: $now,
        ));

        $principal = $verifier->verify($token);
        $this->assertSame(self::TEST_PRINCIPAL, $principal->subject);
        $this->assertSame(strtoupper(self::TEST_ENV), $principal->environmentId);
        $this->assertSame(self::TEST_ORG, $principal->organisationId);
        $this->assertSame('clinician', $principal->role);
        $this->assertSame(['clinician', 'supervisor'], $principal->roles);
        $this->assertSame(['records:read', 'records:write'], $principal->permissions);
        $this->assertSame('aal2', $principal->acr);
        $this->assertSame(['pwd', 'totp'], $principal->amr);
        $this->assertSame($authAt, $principal->authTime?->getTimestamp());
        $this->assertSame($now + 270, $principal->expiresAt->getTimestamp());
        $this->assertTrue($principal->hasPermission('records:read'));
        $this->assertFalse($principal->hasPermission('records:delete'));
        $this->assertFalse($principal->hasPermission(''));
        $this->assertTrue($principal->hasAnyPermission('records:delete', 'records:write'));
        $this->assertFalse($principal->hasAnyPermission('records:delete'));
        $this->assertFalse($principal->hasAnyPermission());
        $this->assertTrue($principal->hasAllPermissions('records:read', 'records:write'));
        $this->assertFalse($principal->hasAllPermissions('records:read', 'records:delete'));
        $this->assertTrue($principal->hasAllPermissions());
        $this->assertSame(1, $fake->jwksFetches());
    }

    public function testAcceptsSingleStringAudienceAndTopLevelFallbacks(): void
    {
        $now = 1760000000;
        $authAt = $now - 120;
        $fake = new FakeCustd(new FakeCustdConfig(
            issuer: 'https://login.custd.test',
            environmentId: self::TEST_ENV,
            audience: self::TEST_AUDIENCE,
        ));
        $verifier = $fake->verifier(static fn (): int => $now);

        $token = $fake->mintToken(new FakeTokenOptions(
            subject: self::TEST_PRINCIPAL,
            organisationId: self::TEST_ORG,
            role: 'billing_viewer',
            roles: [],
            permissions: [],
            audience: self::TEST_AUDIENCE,
            now: $now,
            extraExt: ['acr' => 'aal1', 'auth_time' => $authAt, 'amr' => ['pwd']],
            extraClaims: ['permissions' => ['billing:read'], 'application_roles' => ['billing_viewer']],
        ));

        $principal = $verifier->verify($token);
        $this->assertSame(['billing_viewer'], $principal->roles);
        $this->assertSame(['billing:read'], $principal->permissions);
        $this->assertSame('aal1', $principal->acr);
        $this->assertSame(['pwd'], $principal->amr);
        $this->assertSame($authAt, $principal->authTime?->getTimestamp());
    }

    public function testRefusesInvalidTokensWithExactReasonsAndNoTokenLeakage(): void
    {
        $now = 1760000000;
        $fake = new FakeCustd(new FakeCustdConfig(
            issuer: 'https://login.custd.test',
            environmentId: self::TEST_ENV,
            audience: self::TEST_AUDIENCE,
        ));
        $otherFake = new FakeCustd(new FakeCustdConfig(
            issuer: 'https://login.custd.test',
            environmentId: self::TEST_ENV,
            audience: self::TEST_AUDIENCE,
        ));
        $verifier = $fake->verifier(static fn (): int => $now);

        $valid = $fake->mintToken(new FakeTokenOptions(now: $now));
        $parts = explode('.', $valid);
        $hs256Header = rtrim(strtr(base64_encode('{"alg":"HS256","kid":"fake-key-1"}'), '+/', '-_'), '=');

        $cases = [
            'issuer mismatch' => $fake->mintToken(new FakeTokenOptions(issuer: 'https://other.custd.test', now: $now)),
            'audience mismatch (other)' => $fake->mintToken(new FakeTokenOptions(audience: ['other-app'], now: $now)),
            'audience mismatch (multi)' => $fake->mintToken(new FakeTokenOptions(audience: [self::TEST_AUDIENCE, 'extra'], now: $now)),
            'token expired' => $fake->mintToken(new FakeTokenOptions(expiresInSeconds: -31, now: $now)),
            'token not yet valid' => $fake->mintToken(new FakeTokenOptions(notBefore: $now + 31, now: $now)),
            'environment mismatch' => $fake->mintToken(new FakeTokenOptions(environmentId: self::TEST_OTHER_ENV, now: $now)),
            'audience group missing' => $fake->mintToken(new FakeTokenOptions(groups: ['custd-group-' . self::TEST_ENV . '-other'], now: $now)),
            'not an application access token (purpose)' => $fake->mintToken(new FakeTokenOptions(extraExt: ['token_purpose' => 'application_identity'], now: $now)),
            'not an application access token (kind)' => $fake->mintToken(new FakeTokenOptions(extraExt: ['principal_kind' => 'machine'], now: $now)),
            'principal incomplete (missing org)' => $fake->mintToken(new FakeTokenOptions(organisationId: '', now: $now)),
            'principal incomplete (sub mismatch)' => $fake->mintToken(new FakeTokenOptions(extraExt: ['application_principal_id' => 'other-sub'], now: $now)),
            'token signature is invalid' => $otherFake->mintToken(new FakeTokenOptions(kid: 'fake-key-1', now: $now)),
            'token must be RS256 with a key ID' => $hs256Header . '.' . $parts[1] . '.' . $parts[2],
            'token is empty or too large' => '',
            'token is not a signed JWT' => 'not-a-jwt',
        ];

        foreach ($cases as $label => $token) {
            try {
                $verifier->verify($token);
                $this->fail("Expected refusal for case: {$label}");
            } catch (ApplicationTokenRefusedException $error) {
                $expectedPhrase = preg_replace('/ \([^)]+\)\z/', '', $label);
                $this->assertStringContainsString((string) $expectedPhrase, $error->getMessage());
                if ($token !== '') {
                    $this->assertStringNotContainsString($token, $error->getMessage());
                }
            }
        }
    }

    public function testLongAudienceGroupMatchesGoDerivation(): void
    {
        $longAudience = 'meridian-clinical-records-application-audience-for-staff-portal';
        $expected = 'custd-group-' . self::TEST_ENV . '-meridian-clinical-records-application-audience-f-b20dcd93';
        $this->assertSame($expected, ApplicationTokenVerifier::audienceGroup(self::TEST_ENV, $longAudience));

        $now = 1760000000;
        $fake = new FakeCustd(new FakeCustdConfig(
            issuer: 'https://login.custd.test',
            environmentId: self::TEST_ENV,
            audience: $longAudience,
        ));
        $verifier = $fake->verifier(static fn (): int => $now);
        $principal = $verifier->verify($fake->mintToken(new FakeTokenOptions(now: $now)));
        $this->assertSame([$expected], $principal->groups);
    }

    public function testKeyRotationAndThreeSecondRefetchCooldown(): void
    {
        $now = 1760000000;
        $fake = new FakeCustd(new FakeCustdConfig(
            issuer: 'https://login.custd.test',
            environmentId: self::TEST_ENV,
            audience: self::TEST_AUDIENCE,
        ));
        $verifier = $fake->verifier(static function () use (&$now): int {
            return $now;
        });

        $verifier->verify($fake->mintToken(new FakeTokenOptions(now: $now)));
        $this->assertSame(1, $fake->jwksFetches());

        $fake->rotateSigningKey('fake-key-2');
        $now += 5;
        $verifier->verify($fake->mintToken(new FakeTokenOptions(now: $now)));
        $this->assertSame(2, $fake->jwksFetches());

        // Unknown kid within 3s cooldown must not hit JWKS again.
        $junk = $fake->mintToken(new FakeTokenOptions(kid: 'junk-kid', now: $now));
        $refused = false;
        try {
            $verifier->verify($junk);
        } catch (ApplicationTokenRefusedException) {
            $refused = true;
        }
        $this->assertTrue($refused);
        $this->assertSame(2, $fake->jwksFetches());
    }

    public function testUnavailableJwksKeepsCachedKeysAndReportsUnavailableForUnknownKey(): void
    {
        $now = 1760000000;
        $state = (object) ['fail' => false];
        $fake = new FakeCustd(new FakeCustdConfig(
            issuer: 'https://login.custd.test',
            environmentId: self::TEST_ENV,
            audience: self::TEST_AUDIENCE,
        ));
        $inner = $fake->jwksHttpClient();
        $verifier = new ApplicationTokenVerifier(new ApplicationTokenVerifierConfig(
            issuer: 'https://login.custd.test',
            audience: self::TEST_AUDIENCE,
            environmentId: self::TEST_ENV,
            keyRefreshIntervalSeconds: 10,
            jwksHttpClient: static function (string $url) use ($state, $inner): array {
                if ($state->fail) {
                    return ['status' => 503, 'body' => 'unavailable'];
                }

                return $inner($url);
            },
            clock: static function () use (&$now): int {
                return $now;
            },
        ));

        $t1 = $fake->mintToken(new FakeTokenOptions(now: $now));
        $verifier->verify($t1);

        $state->fail = true;
        $now += 15;
        $verifier->verify($t1);

        $unknown = $fake->mintToken(new FakeTokenOptions(kid: 'rotated-unseen', now: $now));
        $this->expectException(ApplicationTokenKeysUnavailableException::class);
        $verifier->verify($unknown);
    }

    public function testConfigValidation(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        new ApplicationTokenVerifier(new ApplicationTokenVerifierConfig(
            issuer: 'http://remote.example.com',
            audience: self::TEST_AUDIENCE,
            environmentId: self::TEST_ENV,
        ));
    }
}
