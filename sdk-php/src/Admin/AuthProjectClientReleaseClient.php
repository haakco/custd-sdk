<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\AuthProject\ClientRelease;
use HaakCo\Custd\Admin\AuthProject\ClientReleaseList;
use HaakCo\Custd\Admin\AuthProject\ClientReleaseUploadedFile;
use HaakCo\Custd\Admin\AuthProject\CreateClientReleaseRequest;
use HaakCo\Custd\Admin\AuthProject\RequestOptions;

/**
 * AuthProjectClientReleaseClient publishes an environment's downloadable client releases, reached
 * through AuthProjectClient::clientReleases(). A release is created from its manifest, each listed
 * file is uploaded as raw bytes, and the release is verified once every file reads back intact;
 * only the newest verified release is served as the app's latest. Withdrawing stops offering a
 * release and latest falls back to the newest good version.
 */
final class AuthProjectClientReleaseClient
{
    /** @var string|callable():string Bearer token, or a provider run per request. */
    private readonly mixed $token;

    public function __construct(
        private readonly string $baseUrl,
        string|callable $token,
        private readonly mixed $transport,
    ) {
        $this->token = $token;
    }

    /** List the environment's most recent client releases, newest first; a null limit uses the server default. */
    public function list(string $projectId, string $environmentId, ?int $limit = null, ?RequestOptions $options = null): ClientReleaseList
    {
        $path = self::releases($projectId, $environmentId) . ($limit === null ? '' : '?limit=' . $limit);

        return ClientReleaseList::fromPayload($this->call('GET', $path, null, $options));
    }

    /** Record a new, pending client release from its manifest. */
    public function create(
        string $projectId,
        string $environmentId,
        CreateClientReleaseRequest $request,
        ?RequestOptions $options = null,
    ): ClientRelease {
        return ClientRelease::fromPayload($this->call('POST', self::releases($projectId, $environmentId), $request->serialise(), $options));
    }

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
        $path = self::release($projectId, $environmentId, $releaseId)
            . '/files/' . rawurlencode($os) . '/' . rawurlencode($arch) . '/' . rawurlencode($name);

        return ClientReleaseUploadedFile::fromPayload(Http::requestRaw(
            $this->baseUrl,
            $this->token,
            $this->transport,
            'POST',
            $path,
            $bytes,
            'application/octet-stream',
            '/api/v1/admin',
            null,
            $options?->owningUserUuid,
        ));
    }

    /** Read every file back and mark the release verified when all of them match the manifest. */
    public function verify(string $projectId, string $environmentId, string $releaseId, ?RequestOptions $options = null): ClientRelease
    {
        return ClientRelease::fromPayload($this->call('POST', self::release($projectId, $environmentId, $releaseId) . '/verify', null, $options));
    }

    /** Stop offering a withdrawn release; latest falls back to the newest good version. */
    public function withdraw(string $projectId, string $environmentId, string $releaseId, ?RequestOptions $options = null): ClientRelease
    {
        return ClientRelease::fromPayload($this->call('POST', self::release($projectId, $environmentId, $releaseId) . '/withdraw', null, $options));
    }

    private static function releases(string $projectId, string $environmentId): string
    {
        return '/auth-projects/' . rawurlencode($projectId) . '/environments/' . rawurlencode($environmentId) . '/client-releases';
    }

    private static function release(string $projectId, string $environmentId, string $releaseId): string
    {
        return self::releases($projectId, $environmentId) . '/' . rawurlencode($releaseId);
    }

    /** @param array<string, mixed>|null $body */
    private function call(string $method, string $path, ?array $body, ?RequestOptions $options): mixed
    {
        return Http::requestStructured(
            $this->baseUrl,
            $this->token,
            $this->transport,
            $method,
            $path,
            $body,
            '/api/v1/admin',
            $options?->idempotencyKey,
            $options?->owningUserUuid,
        );
    }
}
