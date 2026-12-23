<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Admin\ApiClient;

/**
 * A project environment's server-side app: its declaration (an app server built from a GitHub repository, with an
 * optional PostgreSQL database and private bucket), deploys, removal, read-back and the Custd GitHub App connection.
 */
final class Client
{
    use ApiClient;
    use ClientOperations;

    /** Refuses a removal that names nothing to remove. */
    private static function assertConfirmed(string $confirm): void
    {
        if (trim($confirm) === '') {
            throw new \InvalidArgumentException('custd: app hosting removal needs the project environment UUID as its confirmation');
        }
    }

    /** Refuses a blank source, which must not fall through to an export of the live database. */
    private static function assertSource(?string $sourceId): void
    {
        if ($sourceId !== null && trim($sourceId) === '') {
            throw new \InvalidArgumentException('custd: app hosting export needs a backup source id, or none for the live database');
        }
    }
}
