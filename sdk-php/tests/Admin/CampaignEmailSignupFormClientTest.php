<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Admin;

use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

final class CampaignEmailSignupFormClientTest extends TestCase
{
    public function testItGetsAndUpdatesAnEncodedCompanySignupForm(): void
    {
        $companySlug = 'agency store/001';
        $calls = 0;
        $client = new CustdClient('http://localhost:8080', 'campaign-token', [
            'admin_http_client' => function (string $method, string $url, ?array $body, string $token) use (&$calls): array {
                self::assertSame('http://localhost:8080/api/v1/campaign-email/signup-forms/agency%20store%2F001', $url);
                self::assertSame('campaign-token', $token);

                if ($calls++ === 0) {
                    self::assertSame('GET', $method);
                    self::assertNull($body);

                    return ['status' => 200, 'body' => '{"enabled":false}'];
                }

                self::assertSame('PUT', $method);
                self::assertSame(['enabled' => true], $body);

                return ['status' => 200, 'body' => '{"enabled":true,"url":"https://custd.test/campaign-signup/form-1"}'];
            },
        ]);

        $campaignEmail = $client->adminCampaignEmail();
        $form = $campaignEmail->getSignupForm($companySlug);
        $updated = $campaignEmail->setSignupForm($companySlug, true);

        self::assertFalse($form->enabled);
        self::assertNull($form->url);
        self::assertTrue($updated->enabled);
        self::assertSame('https://custd.test/campaign-signup/form-1', $updated->url);
    }
}
