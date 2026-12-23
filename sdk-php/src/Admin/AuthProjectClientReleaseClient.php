<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\AuthProject\ClientReleaseUploadedFile;
use HaakCo\Custd\Admin\AuthProject\RequestOptions;
use HaakCo\Custd\Path;

/**
 * AuthProjectClientReleaseClient publishes an environment's downloadable client releases, reached
 * through AuthProjectClient::clientReleases(). A release is created from its manifest, each listed
 * file is uploaded as raw bytes, and the release is verified once every file reads back intact;
 * only the newest verified release is served as the app's latest. Withdrawing stops offering a
 * release and latest falls back to the newest good version.
 */
final class AuthProjectClientReleaseClient
{
    use ApiClient;
    use AuthProjectClientReleaseClientOperations;

    /**
     * Store one manifest file of a pending client release, addressed by operating system, architecture
     * and file name; Custd refuses bytes whose size or sha256 differ from the manifest.
     */
    public function uploadFile(
        string $projectId,
        string $environmentId,
        string $releaseId,
        string $os,
        string $arch,
        string $name,
        string $bytes,
        ?RequestOptions $options = null,
    ): ClientReleaseUploadedFile {
        return ClientReleaseUploadedFile::fromPayload($this->http->rawObject(
            'POST',
            '/api/v1/admin/auth-projects/' . Path::segment($projectId) . '/environments/' . Path::segment($environmentId)
                . '/client-releases/' . Path::segment($releaseId)
                . '/files/' . Path::segment($os) . '/' . Path::segment($arch) . '/' . Path::segment($name),
            [],
            $bytes,
            'application/octet-stream',
            headers: ApiHttp::given(['X-Custd-Owning-User-UUID' => $options?->owningUserUuid]),
        ));
    }
}
