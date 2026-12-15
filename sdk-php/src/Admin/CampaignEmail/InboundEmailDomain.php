<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Admin\CompanyDomain\CompanyDomainRecord;
use HaakCo\Custd\Fields;

/**
 * A registered inbound reply domain. A proven company domain verifies it: `companyDomain` names the one that
 * covers it, or the one to prove, and while it is unverified `proofRecord` is that company domain's one TXT
 * record, which proves it and every name under it.
 */
final readonly class InboundEmailDomain
{
    public function __construct(
        public string $uuid,
        public string $domain,
        public ?string $companyDomain,
        public ?CompanyDomainRecord $proofRecord,
        public ?string $verifiedAt,
        public bool $emitContactEvent,
        public bool $deliverWebhook,
        public int $retentionDays,
        public ?string $revokedAt,
        public string $createdAt,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $proofRecord = Fields::optionalObject($payload, 'proofRecord');

        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'domain'),
            Fields::optionalString($payload, 'companyDomain'),
            $proofRecord === null ? null : CompanyDomainRecord::fromPayload($proofRecord),
            Fields::optionalString($payload, 'verifiedAt'),
            Fields::boolean($payload, 'emitContactEvent'),
            Fields::boolean($payload, 'deliverWebhook'),
            Fields::integer($payload, 'retentionDays'),
            Fields::optionalString($payload, 'revokedAt'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}
