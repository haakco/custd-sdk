<?php

declare(strict_types=1);

namespace HaakCo\Custd\Database;

/**
 * Thrown when a mapped database key violates Hosting's strict key grammar.
 */
final class OrgDatabaseInvalidKeyException extends \InvalidArgumentException
{
}
