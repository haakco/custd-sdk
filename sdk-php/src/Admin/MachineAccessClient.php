<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * MachineAccessClient sets what a company's machine credentials (OAuth clients) may do, per feature area. The
 * policy only narrows: an allowed area still needs the client's own scopes. A blocked call is refused with an
 * AdminProblemException whose problem code is Problem::MACHINE_ACCESS_BLOCKED_CODE and whose machineAccess names
 * the area and the setting that blocked it.
 *
 * A tenant administrator manages its own company; platform authority names it with $companySlug. The per-machine
 * routes resolve the company from the client.
 */
final class MachineAccessClient
{
    use ApiClient;
    use MachineAccessClientOperations;
}
