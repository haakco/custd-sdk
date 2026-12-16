<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppHosting\Environment;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** A domain names the company domain whose record proves it, and a domain without one still decodes. */
final class AppHostingDomainTest extends TestCase
{
    public function testDomainsReadTheCompanyDomain(): void
    {
        $body = '{"domains":['
            .'{"id":"d1","hostname":"app.example.com","target":"pages","state":"proof_needed","main":true,'
            .'"companyDomain":"example.com","records":[{"purpose":"ownership","type":"TXT",'
            .'"name":"_custd-challenge.example.com","value":"custd-domain-verification=tok"}]},'
            .'{"id":"d2","hostname":"api.example.org","target":"server","state":"proof_needed","main":false,"records":[]}]}';
        $transport = static fn (): array => ['status' => 200, 'body' => $body, 'headers' => []];
        $client = new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]);

        [$covered, $unknown] = $client->appHosting()->domains(new Environment('acme', 'env-1'))->domains;

        self::assertSame('example.com', $covered->companyDomain);
        self::assertSame('_custd-challenge.example.com', $covered->records[0]->name);
        self::assertNull($unknown->companyDomain);
        self::assertSame([], $unknown->records);
    }
}
