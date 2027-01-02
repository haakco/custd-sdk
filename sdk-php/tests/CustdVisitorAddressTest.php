<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\CustdVisitorAddress;
use PHPUnit\Framework\TestCase;

final class CustdVisitorAddressTest extends TestCase
{
    public function testVerifiesTheSignedHeader(): void
    {
        $cases = self::fixture()['cases'];
        self::assertNotEmpty($cases);
        foreach ($cases as $case) {
            self::assertSame($case['address'], CustdVisitorAddress::verify(
                $case['publicKey'],
                $case['environmentId'],
                $case['header'],
                nowUnix: $case['nowUnix'],
            ), $case['name']);
        }
    }

    public function testAnswersNothingForAMissingHeaderOrSetting(): void
    {
        self::assertNull(CustdVisitorAddress::verify(null, null, null));
    }

    public function testReadsTheForwardedChain(): void
    {
        $cases = self::fixture()['forwarded'];
        self::assertNotEmpty($cases);
        foreach ($cases as $case) {
            self::assertSame(
                $case['address'],
                CustdVisitorAddress::forwarded($case['forwardedFor'], $case['trustedProxyCidrs']),
                $case['name'],
            );
        }
    }

    /**
     * @return array{
     *     cases: list<array{name: string, publicKey: string, environmentId: string, header: string, nowUnix: int, address: ?string}>,
     *     forwarded: list<array{name: string, forwardedFor: string, trustedProxyCidrs: string, address: ?string}>
     * }
     */
    private static function fixture(): array
    {
        $raw = file_get_contents(__DIR__ . '/../../contract-fixtures/custd-visitor-address.json');
        self::assertIsString($raw);

        return json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
    }
}
