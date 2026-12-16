<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

enum EmailAddressCheckReason: string
{
    case MxFound = 'mx_found';
    case ARecordFallback = 'a_record_fallback';
    case Syntax = 'syntax';
    case ReservedDomain = 'reserved_domain';
    case NullMx = 'null_mx';
    case DomainNotFound = 'domain_not_found';
    case NoMailRoute = 'no_mail_route';
    case UnroutableMx = 'unroutable_mx';
    case DnsLookupUnavailable = 'dns_lookup_unavailable';
}
