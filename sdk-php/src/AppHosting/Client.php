<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Admin\ApiClient;
use HaakCo\Custd\Path;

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

    /** Upload one backup file for an open temporary site copy import. */
    public function uploadSiteCopyImportFile(
        Environment $environment,
        string $siteCopyUuid,
        string $importUuid,
        string $filename,
        string $bytes,
    ): SiteCopyImport {
        if ($filename === '' || preg_match('/["\r\n]/', $filename) === 1) {
            throw new \InvalidArgumentException('custd: import filename must be non-empty and contain no quotes or line breaks');
        }
        $boundary = 'custd-' . bin2hex(random_bytes(12));
        $body = "--{$boundary}\r\n"
            . 'Content-Disposition: form-data; name="file"; filename="' . addcslashes($filename, "\"\\\r\n") . "\"\r\n"
            . "Content-Type: application/octet-stream\r\n\r\n"
            . $bytes . "\r\n--{$boundary}--\r\n";

        return SiteCopyImport::fromPayload($this->http->rawObject(
            'POST',
            '/api/v1/app-hosting/companies/' . Path::segment($environment->companySlug)
                . '/environments/' . Path::segment($environment->projectEnvironmentUuid)
                . '/site-copies/' . Path::segment($siteCopyUuid)
                . '/imports/' . Path::segment($importUuid)
                . '/files',
            [],
            $body,
            "multipart/form-data; boundary={$boundary}",
        ));
    }
}
