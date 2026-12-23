<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * AccountingEvidenceClient records and lists the accounting evidence reports reconcile against.
 */
final class AccountingEvidenceClient
{
    use ApiClient;
    use AccountingEvidenceClientOperations;
}
