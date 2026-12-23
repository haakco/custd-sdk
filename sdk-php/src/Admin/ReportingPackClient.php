<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * ReportingPackClient owns the admin-owned reporting-pack lifecycle and the
 * reviewed setup templates. The authority model is company_id; the SDK sends no
 * tenant slug on these surfaces. The setup-template bind is a pure build: it
 * creates no data, grants no scope, and writes no generation, so its result must
 * be posted through createDraft/preview only when the caller intends to.
 */
final class ReportingPackClient
{
    use ApiClient;
    use ReportingPackClientOperations;
}
