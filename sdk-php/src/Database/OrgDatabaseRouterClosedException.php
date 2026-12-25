<?php

declare(strict_types=1);

namespace HaakCo\Custd\Database;

/**
 * Thrown when a database lookup arrives after OrgDBRouter::close().
 */
final class OrgDatabaseRouterClosedException extends \RuntimeException
{
}
