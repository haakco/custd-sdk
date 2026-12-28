<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\CustdSignature;
use PHPUnit\Framework\TestCase;

/** The alert and app notification webhook signature, against the contract every SDK shares. */
final class CustdNotificationSignatureTest extends TestCase
{
    public function test_contract(): void
    {
        $fixture = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/custd-notification-signature.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        self::assertNotEmpty($fixture['cases']);
        foreach ($fixture['cases'] as $case) {
            self::assertSame($case['valid'], CustdSignature::verifyNotification(
                $case['secret'],
                $case['header'],
                $case['timestamp'],
                (string) base64_decode($case['bodyBase64'], true),
                $case['toleranceSeconds'] ?? CustdSignature::DEFAULT_TOLERANCE_SECONDS,
                $case['nowUnix'],
            ), $case['name']);
        }
        $case = $fixture['cases'][0];
        self::assertFalse(CustdSignature::verifyNotification($case['secret'], null, $case['timestamp'], '', nowUnix: $case['nowUnix']));
        self::assertFalse(CustdSignature::verifyNotification($case['secret'], $case['header'], null, '', nowUnix: $case['nowUnix']));
    }

    public function test_names_the_headers_custd_sends(): void
    {
        self::assertSame('X-Custd-Signature', CustdSignature::NOTIFICATION_HEADER);
        self::assertSame('X-Custd-Timestamp', CustdSignature::NOTIFICATION_TIMESTAMP_HEADER);
    }
}
