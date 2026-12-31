<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AuthProject\AddContactEmailRequest;
use HaakCo\Custd\Admin\AuthProject\AddContactPhoneRequest;
use HaakCo\Custd\App\AppProfileClient;
use HaakCo\Custd\App\ConfirmContactVerificationRequest;
use HaakCo\Custd\App\ContactVerificationChallengeResponse;
use PHPUnit\Framework\TestCase;

final class AppProfileContactsTest extends TestCase
{
    public function test_self_service_contact_points_routes_and_dtos(): void
    {
        $calls = [];
        $email = [
            'id' => 'email-1',
            'email' => 'ada@example.com',
            'isPrimary' => true,
            'verified' => true,
            'createdAt' => '2026-11-20T06:00:00Z',
            'updatedAt' => '2026-11-20T06:00:00Z',
        ];
        $phone = [
            'id' => 'phone-1',
            'e164' => '+27821234567',
            'epp' => '+27.821234567',
            'international' => '+27 82 123 4567',
            'national' => '082 123 4567',
            'numberType' => 'mobile',
            'isPrimary' => true,
            'verified' => false,
            'createdAt' => '2026-11-20T06:00:00Z',
            'updatedAt' => '2026-11-20T06:00:00Z',
        ];

        $transport = static function (string $method, string $url, array|string|null $body, string $token, array $headers) use (&$calls, $email, $phone): array {
            self::assertSame('app-user-token', $token);
            $path = (string) parse_url($url, PHP_URL_PATH);
            $calls[] = [$method, $path];
            if ($path === '/api/v1/app/profile/contacts' || $method === 'DELETE') {
                $payload = ['emails' => [$email], 'phones' => null, 'defaultPhoneRegion' => 'ZA'];
            } elseif (str_ends_with($path, '/verify')) {
                $payload = [
                    'contactKind' => str_contains($path, '/phones/') ? 'phone' : 'email',
                    'linkId' => 'link-1',
                    'destination' => 'masked',
                    'expiresAt' => '2026-11-20T06:15:00Z',
                    'lastSentAt' => '2026-11-20T06:00:00Z',
                ];
            } elseif (str_contains($path, '/phones')) {
                $payload = $phone;
            } else {
                $payload = $email;
            }

            return ['status' => 200, 'body' => json_encode($payload, JSON_THROW_ON_ERROR), 'headers' => ['content-type' => 'application/json']];
        };

        $client = new AppProfileClient('https://api.custd.test', 'app-user-token', $transport);

        $listed = $client->listContacts();
        self::assertSame('ZA', $listed->defaultPhoneRegion);
        self::assertCount(1, $listed->emails);
        self::assertSame([], $listed->phones);

        self::assertSame('ada@example.com', $client->addEmail(new AddContactEmailRequest('ada@example.com'))->email);
        self::assertTrue($client->promoteEmail('email-1')->isPrimary);
        self::assertSame(
            ContactVerificationChallengeResponse::KIND_EMAIL,
            $client->startEmailVerification('email-1')->contactKind,
        );
        self::assertTrue(
            $client->confirmEmailVerification('email-1', new ConfirmContactVerificationRequest('123456'))->verified,
        );
        self::assertCount(1, $client->removeEmail('email-1')->emails);

        self::assertSame(
            '+27.821234567',
            $client->addPhone(new AddContactPhoneRequest('082 123 4567', 'ZA'))->epp,
        );
        self::assertSame('+27821234567', $client->promotePhone('phone-1')->e164);
        self::assertSame(
            ContactVerificationChallengeResponse::KIND_PHONE,
            $client->startPhoneVerification('phone-1')->contactKind,
        );
        self::assertSame(
            '+27821234567',
            $client->confirmPhoneVerification('phone-1', new ConfirmContactVerificationRequest('654321'))->e164,
        );
        self::assertSame([], $client->removePhone('phone-1')->phones);

        self::assertSame([
            ['GET', '/api/v1/app/profile/contacts'],
            ['POST', '/api/v1/app/profile/contacts/emails'],
            ['POST', '/api/v1/app/profile/contacts/emails/email-1/primary'],
            ['POST', '/api/v1/app/profile/contacts/emails/email-1/verify'],
            ['POST', '/api/v1/app/profile/contacts/emails/email-1/verify/confirm'],
            ['DELETE', '/api/v1/app/profile/contacts/emails/email-1'],
            ['POST', '/api/v1/app/profile/contacts/phones'],
            ['POST', '/api/v1/app/profile/contacts/phones/phone-1/primary'],
            ['POST', '/api/v1/app/profile/contacts/phones/phone-1/verify'],
            ['POST', '/api/v1/app/profile/contacts/phones/phone-1/verify/confirm'],
            ['DELETE', '/api/v1/app/profile/contacts/phones/phone-1'],
        ], $calls);

        $confirm = new ConfirmContactVerificationRequest('999888');
        self::assertSame(['code' => '<redacted>'], $confirm->__debugInfo());
    }
}
