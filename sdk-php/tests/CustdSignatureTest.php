<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppNotifications\SigningSecretResponse;
use HaakCo\Custd\CustdSignature;
use PHPUnit\Framework\TestCase;

final class CustdSignatureTest extends TestCase
{
    private static function sign(string $secret, int $timestamp, string $body): string
    {
        return sprintf('t=%d,v1=%s', $timestamp, hash_hmac('sha256', $timestamp . '.' . $body, $secret));
    }

    public function test_exports_previous_job_signature_header_constant(): void
    {
        self::assertSame('X-Custd-Job-Signature', CustdSignature::JOB_HEADER);
        self::assertSame('X-Custd-Job-Signature-Previous', CustdSignature::JOB_PREVIOUS_HEADER);
    }

    public function test_negative_tolerance_fails_closed(): void
    {
        $now = 1797600000;
        $body = '{"jobId":"job-1"}';
        $header = self::sign('jobsec_primary', $now, $body);

        self::assertFalse(CustdSignature::verify('jobsec_primary', $header, $body, -1, $now));
        self::assertFalse(CustdSignature::verify('jobsec_primary', $header, $body, -300, $now));
        self::assertTrue(CustdSignature::verify('jobsec_primary', $header, $body, 0, $now));
        self::assertFalse(CustdSignature::verify('jobsec_primary', $header, $body, 0, $now + 1));
    }

    public function test_dual_header_and_dual_secret_verification(): void
    {
        $now = 1797600000;
        $body = '{"jobId":"job-42"}';
        $oldSecret = 'jobsec_old';
        $newSecret = 'jobsec_new';
        $sigOld = self::sign($oldSecret, $now, $body);
        $sigNew = self::sign($newSecret, $now, $body);
        $sigUnknown = self::sign('jobsec_unknown', $now, $body);
        $sigOldExpired = self::sign($oldSecret, $now - 301, $body);

        // App still configured with only the old secret verifies via X-Custd-Job-Signature-Previous.
        self::assertTrue(CustdSignature::verify(
            $oldSecret,
            $sigNew,
            $body,
            CustdSignature::DEFAULT_TOLERANCE_SECONDS,
            $now,
            previousHeader: $sigOld,
        ));

        // App configured with new + previous secret verifies an in-flight call signed only with the old secret.
        self::assertTrue(CustdSignature::verify(
            $newSecret,
            $sigOld,
            $body,
            CustdSignature::DEFAULT_TOLERANCE_SECONDS,
            $now,
            previousSecret: $oldSecret,
        ));

        // App configured with both secrets and both headers verifies.
        self::assertTrue(CustdSignature::verify(
            $newSecret,
            $sigNew,
            $body,
            CustdSignature::DEFAULT_TOLERANCE_SECONDS,
            $now,
            previousSecret: $oldSecret,
            previousHeader: $sigOld,
        ));

        // Missing or malformed primary header still verifies when previousHeader is valid.
        self::assertTrue(CustdSignature::verify(
            $oldSecret,
            null,
            $body,
            CustdSignature::DEFAULT_TOLERANCE_SECONDS,
            $now,
            previousHeader: $sigOld,
        ));
        self::assertTrue(CustdSignature::verify(
            $oldSecret,
            'malformed',
            $body,
            CustdSignature::DEFAULT_TOLERANCE_SECONDS,
            $now,
            previousHeader: $sigOld,
        ));

        // Expired previousHeader is rejected.
        self::assertFalse(CustdSignature::verify(
            $oldSecret,
            $sigNew,
            $body,
            CustdSignature::DEFAULT_TOLERANCE_SECONDS,
            $now,
            previousHeader: $sigOldExpired,
        ));

        // Unknown secrets fail closed.
        self::assertFalse(CustdSignature::verify(
            $newSecret,
            $sigUnknown,
            $body,
            CustdSignature::DEFAULT_TOLERANCE_SECONDS,
            $now,
            previousSecret: $oldSecret,
            previousHeader: $sigUnknown,
        ));

        // Empty secrets fail closed.
        self::assertFalse(CustdSignature::verify(
            '',
            $sigOld,
            $body,
            CustdSignature::DEFAULT_TOLERANCE_SECONDS,
            $now,
            previousSecret: '',
            previousHeader: $sigOld,
        ));

        // Non-empty previousSecret still verifies if primary secret is empty (matches Go/JS/Python SDKs).
        self::assertTrue(CustdSignature::verify(
            '',
            $sigOld,
            $body,
            CustdSignature::DEFAULT_TOLERANCE_SECONDS,
            $now,
            previousSecret: $oldSecret,
        ));
    }

    public function test_signing_secret_response_payload_and_redaction(): void
    {
        $single = SigningSecretResponse::fromPayload((object) ['signingSecret' => 'jobsec_only']);
        self::assertSame('jobsec_only', $single->signingSecret);
        self::assertNull($single->previousSigningSecret);
        self::assertNull($single->previousSigningSecretExpiresAt);

        $dual = SigningSecretResponse::fromPayload((object) [
            'signingSecret' => 'jobsec_new',
            'previousSigningSecret' => 'jobsec_old',
            'previousSigningSecretExpiresAt' => '2026-12-29T12:00:00Z',
        ]);
        self::assertSame('jobsec_new', $dual->signingSecret);
        self::assertSame('jobsec_old', $dual->previousSigningSecret);
        self::assertSame('2026-12-29T12:00:00Z', $dual->previousSigningSecretExpiresAt);

        $debug = $dual->__debugInfo();
        self::assertSame('<redacted>', $debug['signingSecret']);
        self::assertSame('<redacted>', $debug['previousSigningSecret']);
        self::assertSame('2026-12-29T12:00:00Z', $debug['previousSigningSecretExpiresAt']);
        $printed = print_r($dual, true);
        self::assertStringNotContainsString('jobsec_new', $printed);
        self::assertStringNotContainsString('jobsec_old', $printed);
    }
}
