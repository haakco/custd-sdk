<?php

declare(strict_types=1);

namespace HaakCo\Custd\Database;

/**
 * Thrown when an organisation's database credential is missing, malformed, or could not be opened.
 * Never contains database passwords or connection URLs.
 */
final class OrgDatabaseUnavailableException extends \RuntimeException
{
}
