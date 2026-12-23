<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * DataLabelClient keeps the tenant's data label definitions and values, their defaults on event types and their
 * assignments to schema fields, and reads the label catalogue and usage. A system administrator names the tenant
 * with companySlug.
 */
final class DataLabelClient
{
    use ApiClient;
    use DataLabelClientOperations;
}
