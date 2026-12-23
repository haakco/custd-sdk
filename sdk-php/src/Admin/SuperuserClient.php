<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SuperuserClient grants and removes the platform superuser role. It needs platform authority, and every call returns
 * the updated list.
 */
final class SuperuserClient
{
    use ApiClient;
    use SuperuserClientOperations;
}
