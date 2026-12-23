<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\AuthProject\AppReleaseUploadedFile;
use HaakCo\Custd\Admin\AuthProject\RequestOptions;
use HaakCo\Custd\Path;

/**
 * AuthProjectReleaseClient publishes a hosted environment's releases, reached through
 * AuthProjectClient::releases(). A release is created from its manifest, each listed file is
 * uploaded as raw bytes, the release is verified once every file reads back intact, and a verified
 * release is promoted to the environment's host. The environment must have hosting enabled.
 */
final class AuthProjectReleaseClient
{
    use ApiClient;
    use AuthProjectReleaseClientOperations;

    /** Store one manifest file of a pending release; Custd refuses bytes whose size or sha256 differ from it. */
    public function uploadFile(
        string $projectId,
        string $environmentId,
        string $releaseId,
        string $filePath,
        string $bytes,
        ?RequestOptions $options = null,
    ): AppReleaseUploadedFile {
        return AppReleaseUploadedFile::fromPayload($this->http->rawObject(
            'POST',
            '/api/v1/admin/auth-projects/' . Path::segment($projectId) . '/environments/' . Path::segment($environmentId)
                . '/releases/' . Path::segment($releaseId) . '/files',
            ['path' => $filePath],
            $bytes,
            'application/octet-stream',
            headers: ApiHttp::given(['X-Custd-Owning-User-UUID' => $options?->owningUserUuid]),
        ));
    }
}
