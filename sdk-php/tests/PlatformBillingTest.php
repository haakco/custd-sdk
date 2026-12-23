<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\Audit\AuditOutcome;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Storefront\InvoiceBuyer;
use HaakCo\Custd\Storefront\PartnerProductTermsPageRequest;
use HaakCo\Custd\Storefront\PartnerReferralPageRequest;
use HaakCo\Custd\Storefront\SellerInvoiceListRequest;
use HaakCo\Custd\Storefront\UsageConsentBasis;
use HaakCo\Custd\Storefront\UsageInvoiceOptIn;
use PHPUnit\Framework\TestCase;

/** Billing and audit fields for platform staff who act for a company. */
final class PlatformBillingTest extends TestCase
{
    private const PERSON = '0198a3b2-0000-7000-8000-000000000011';

    /** The calls that Custd describes without a companySlug. */
    private const WITHOUT_ACTING_COMPANY = [
        'billing POST /api/v1/billing/storefronts/{storefront}/capacity-offers',
        'billing POST /api/v1/billing/storefronts/{storefront}/purchase-handoffs',
        'billing GET /api/v1/billing/storefronts/{storefront}/purchase-handoffs/{handoff}',
        'billing POST /api/v1/billing/storefronts/{storefront}/purchase-handoffs/{handoff}/cancel',
    ];

    public function testEveryBillingCallNamesTheActingCompany(): void
    {
        $covered = 0;
        foreach (SurfaceConformanceTest::table() as [$id, , , $call]) {
            if (! str_starts_with($id, 'billing ')) {
                continue;
            }
            if (in_array($id, self::WITHOUT_ACTING_COMPANY, true)) {
                self::assertNull(self::companySent($call, 'acme'), $id);

                continue;
            }
            $covered++;
            self::assertSame('acme', self::companySent($call, 'acme'), $id);
            self::assertNull(self::companySent($call, null), $id);
        }
        self::assertGreaterThan(0, $covered);
    }

    public function testActingCompanyKeepsTheCallsOwnQuery(): void
    {
        $calls = [];
        self::client($calls, (object) ['invoices' => []], 'acme')->storefronts()->listSellerInvoices(new SellerInvoiceListRequest('shop', 'previous'));

        self::assertSame('http://localhost:8080/api/v1/billing/storefronts/shop/invoices?before=previous&companySlug=acme', $calls[0]['url']);
    }

    public function testInvoicesNameTheBuyerAddressOnlyWhenGiven(): void
    {
        $email = self::billing()->buyerEmail;
        $buyer = new InvoiceBuyer($email);
        $calls = [];
        $storefronts = self::client($calls, self::fixture('storefront-purchase.json'))->storefronts();
        $storefronts->checkout('shop', 'quote');
        $storefronts->checkout('shop', 'quote', $buyer);
        $storefronts->issueStorefrontInvoice('shop', 'quote', $buyer);
        self::assertSame([null, ['buyerEmail' => $email], ['buyerEmail' => $email]], array_column($calls, 'body'));

        $usage = [];
        $issued = self::billing()->issuedUsage;
        // The shared answer leaves out what Custd describes on every invoice.
        $issued->invoice->scope = $issued->usage->line->scope;
        $issued->invoice->billTo = (object) ['companyUuid' => 'buyer-1', 'name' => 'Acme', 'email' => $email];
        $issued->invoice->businessTimeZone = 'Africa/Johannesburg';
        $issued->invoice->sellerName = 'HaakCo';
        $result = self::client($usage, $issued)->storefronts()->issueUsageInvoice('shop', 'enrollment', $buyer);
        self::assertSame(['buyerEmail' => $email], $usage[0]['body']);
        self::assertSame('platform-operator', $result->invoice?->buyerClientId);
        self::assertNull($result->invoice->buyerUserUuid);
    }

    public function testScheduledIssuanceNamesTheBuyerAddressAndWhoConsented(): void
    {
        $email = self::billing()->buyerEmail;
        $calls = [];
        $schedule = self::client($calls, self::billing()->usageSchedule)->storefronts()
            ->scheduleUsageInvoice('shop', 'enrollment', new UsageInvoiceOptIn(true, $email));

        self::assertSame(['invoiceOnlyAttested' => true, 'buyerEmail' => $email], $calls[0]['body']);
        self::assertSame(['invoiceOnlyAttested' => true], (new UsageInvoiceOptIn(true))->serialise());
        self::assertSame(UsageConsentBasis::PlatformOperator, $schedule->consentBasis);
        self::assertSame('platform-operator', $schedule->consentedByClientId);
        self::assertNull($schedule->consentedByUserUuid);
        self::assertSame('support_automation_off', $schedule->reason);
    }

    public function testPartnerTermsNameThePersonOrMachineThatRecordedThem(): void
    {
        $calls = [];
        $products = self::client($calls, self::billing()->partnerProductTerms)->storefronts()
            ->listPartnerProductTerms(new PartnerProductTermsPageRequest('shop', 'offer'));
        $referrals = self::client($calls, self::billing()->referralTerms)->storefronts()
            ->listPartnerReferralTerms('partner', new PartnerReferralPageRequest());

        foreach ([$products->versions, $referrals->versions] as [$machine, $person]) {
            self::assertSame('platform-operator', $machine->recordedByClientId);
            self::assertNull($machine->recordedByUserUuid);
            self::assertSame(self::PERSON, $person->recordedByUserUuid);
            self::assertNull($person->recordedByClientId);
        }
    }

    public function testAuditEventsKeepTheRequestTheyDescribe(): void
    {
        $calls = [];
        [$viewed, $unrecorded, $plain] = self::client($calls, self::fixture('audit-request-details.json'))->adminAudit()->listEvents()->events;

        self::assertSame(AuditOutcome::VIEWED, $viewed->outcome);
        self::assertSame('billing', $viewed->service);
        self::assertSame('GET', $viewed->method);
        self::assertSame('/api/v1/billing/storefronts/{storefront}/invoices', $viewed->path);
        self::assertSame('billing.storefronts.manage', $viewed->permission);
        self::assertSame(AuditOutcome::NOT_RECORDED, $unrecorded->outcome);
        self::assertSame('operation-2', $unrecorded->operationId);
        self::assertNull($plain->service);
    }

    /** @param \Closure(CustdClient): mixed $call */
    private static function companySent(\Closure $call, ?string $acting): ?string
    {
        $calls = [];
        try {
            $call(self::client($calls, new \stdClass(), $acting));
        } catch (\UnexpectedValueException) {
            // An empty answer may not decode; only the request matters here.
        }
        parse_str((string) parse_url($calls[0]['url'], PHP_URL_QUERY), $query);
        $company = $query['companySlug'] ?? null;

        return is_string($company) ? $company : null;
    }

    /**
     * @param list<array{url: string, body: mixed}> $calls
     *
     * @param-out list<array{url: string, body: mixed}> $calls
     */
    private static function client(array &$calls, \stdClass $answer, ?string $acting = null): CustdClient
    {
        $transport = static function (string $method, string $url, mixed $body) use (&$calls, $answer): array {
            $calls[] = ['url' => $url, 'body' => $body];

            return ['status' => 200, 'body' => json_encode($answer, JSON_THROW_ON_ERROR)];
        };

        return new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport, 'acting_company_slug' => $acting]);
    }

    private static function billing(): \stdClass
    {
        return self::fixture('storefront-platform-billing.json');
    }

    private static function fixture(string $name): \stdClass
    {
        $fixture = json_decode((string) file_get_contents(dirname(__DIR__, 2) . '/contract-fixtures/' . $name), false, 512, JSON_THROW_ON_ERROR);
        self::assertInstanceOf(\stdClass::class, $fixture);

        return $fixture;
    }
}
