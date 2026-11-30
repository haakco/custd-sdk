<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AuthProject\ApplicationProfileValue;
use HaakCo\Custd\Admin\AuthProject\ProfileValuesRequest as AdminProfileValuesRequest;
use HaakCo\Custd\App\AppProfileClient;
use HaakCo\Custd\App\ApplicationIdentityClaims;
use HaakCo\Custd\App\ApplicationProfileAddress;
use HaakCo\Custd\App\ProfileValue;
use HaakCo\Custd\App\ProfileValuesRequest;
use PHPUnit\Framework\TestCase;

final class ApplicationProfileContactTest extends TestCase
{
    public function testProfileReadsAddressAndClearsWithEmptyValuesOrAnEmptyAddress(): void
    {
        $bodies = [];
        $profile = new AppProfileClient('https://api.custd.test', 'app-token', static function (string $method, string $url, mixed $body) use (&$bodies): array {
            $bodies[] = json_encode($body, JSON_THROW_ON_ERROR);

            return ['status' => 200, 'body' => '{"fields":[],"address":{"locality":"Cape Town","country":"ZA","formatted":"Cape Town\nZA"},"phoneNumberVerified":false}'];
        });

        $read = $profile->update(new ProfileValuesRequest([new ProfileValue('locale', '')], new ApplicationProfileAddress()));
        $profile->update(new ProfileValuesRequest(address: new ApplicationProfileAddress(streetAddress: '1 Main Rd', country: 'ZA', formatted: 'ignored')));

        self::assertSame("Cape Town\nZA", $read->address?->formatted);
        self::assertFalse($read->phoneNumberVerified);
        self::assertSame([
            '{"values":[{"fieldKey":"locale","value":""}],"address":{}}',
            '{"address":{"streetAddress":"1 Main Rd","country":"ZA"}}',
        ], $bodies);
        $admin = new AdminProfileValuesRequest([new ApplicationProfileValue('phone_number', '')]);
        self::assertSame(['values' => [['fieldKey' => 'phone_number', 'value' => '']]], $admin->toPayload());
        self::assertEquals(['address' => (object) []], (new AdminProfileValuesRequest(address: new ApplicationProfileAddress()))->toPayload());
    }

    public function testIdentityClaimsReadTheStandardClaims(): void
    {
        $payload = json_decode('{"sub":"principal-1","name":"Ada","updated_at":1764500000,"email":"ada@example.com","email_verified":true,'
            . '"phone_number":"+27215550100","phone_number_verified":false,"address":{"street_address":"1 Main Rd","postal_code":"8001","country":"ZA"}}', false, 512, JSON_THROW_ON_ERROR);
        self::assertInstanceOf(\stdClass::class, $payload);
        $claims = ApplicationIdentityClaims::fromPayload($payload);

        self::assertSame('principal-1', $claims->subject);
        self::assertTrue($claims->emailVerified);
        self::assertFalse($claims->phoneNumberVerified);
        self::assertSame(1764500000, $claims->updatedAt);
        self::assertSame('8001', $claims->address?->postalCode);
        self::assertNull($claims->locale);
    }
}
