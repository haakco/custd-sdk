<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\CompanyDomain\CompanyDomain;
use HaakCo\Custd\Admin\CompanyDomain\CompanyDomainCreateRequest;
use HaakCo\Custd\Admin\CompanyDomain\CompanyDomainList;
use HaakCo\Custd\Admin\CompanyDomain\DomainTakeover;

/**
 * CompanyDomainClient manages the domains a company proves it controls in DNS. A proven domain covers
 * itself and every name under it on apps, sign-in, reply email and Site Insights. Each call acts on the
 * caller's company; a platform operator names another with `$companySlug`. It needs `sites.manage`;
 * approve and withdrawApproval need `platform.sites.approve`.
 */
final class CompanyDomainClient
{
    private const PATH = '/api/v1/domains';

    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * List the company's domains, by name.
     */
    public function list(?string $companySlug = null): CompanyDomainList
    {
        return CompanyDomainList::fromPayload($this->http->object('GET', self::PATH, ['companySlug' => $companySlug]));
    }

    /**
     * Ask to prove a domain and return the TXT record to publish. A domain the company has is returned as it is.
     */
    public function add(CompanyDomainCreateRequest $request, ?string $companySlug = null): CompanyDomain
    {
        return CompanyDomain::fromPayload($this->http->object('POST', self::PATH, ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Get one domain and its record.
     */
    public function get(string $domainUuid, ?string $companySlug = null): CompanyDomain
    {
        return $this->domain('GET', self::item($domainUuid), $companySlug);
    }

    /**
     * Look the record up now. A missing record never unproves a proven domain.
     */
    public function check(string $domainUuid, ?string $companySlug = null): CompanyDomain
    {
        return $this->domain('POST', self::item($domainUuid) . '/check', $companySlug);
    }

    /**
     * Remove a domain. Names already in use keep working; new names under it need a proof again.
     */
    public function remove(string $domainUuid, ?string $companySlug = null): void
    {
        $this->http->none('DELETE', self::item($domainUuid), ['companySlug' => $companySlug]);
    }

    /**
     * Prove a domain on staff confirmation, for a company that cannot publish to its DNS.
     */
    public function approve(string $domainUuid, ?string $companySlug = null): CompanyDomain
    {
        return $this->domain('POST', self::item($domainUuid) . '/approval', $companySlug);
    }

    /**
     * Withdraw a staff approval; a domain proven by its record stays proven.
     */
    public function withdrawApproval(string $domainUuid, ?string $companySlug = null): CompanyDomain
    {
        return $this->domain('DELETE', self::item($domainUuid) . '/approval', $companySlug);
    }

    /**
     * List the names under the domain another company holds and whether each can be taken. It changes nothing.
     */
    public function previewTakeover(string $domainUuid, ?string $companySlug = null): DomainTakeover
    {
        return $this->sendTakeover('GET', $domainUuid, $companySlug);
    }

    /**
     * Take the names under the domain another company holds, when the domain's record is found in DNS now and the
     * holder's own record is gone. Holdings that cannot be taken carry a refusal; repeating resumes one left part done.
     */
    public function takeOver(string $domainUuid, ?string $companySlug = null): DomainTakeover
    {
        return $this->sendTakeover('POST', $domainUuid, $companySlug);
    }

    private function sendTakeover(string $method, string $domainUuid, ?string $companySlug): DomainTakeover
    {
        return DomainTakeover::fromPayload(
            $this->http->object($method, self::item($domainUuid) . '/take-over', ['companySlug' => $companySlug]),
        );
    }

    private function domain(string $method, string $path, ?string $companySlug): CompanyDomain
    {
        return CompanyDomain::fromPayload($this->http->object($method, $path, ['companySlug' => $companySlug]));
    }

    private static function item(string $domainUuid): string
    {
        return self::PATH . '/' . rawurlencode($domainUuid);
    }
}
