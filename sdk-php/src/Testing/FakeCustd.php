<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

use HaakCo\Custd\Auth\ApplicationTokenVerifier;
use HaakCo\Custd\Auth\ApplicationTokenVerifierConfig;
use HaakCo\Custd\CustdClient;

/**
 * In-memory Custd test double with a real RS256 keypair and token minter.
 *
 * Covers signed-in people & roles, private files & grants, app notifications, live realtime
 * updates, and audit/usage recording. Any unhandled route throws FakeCustdUnsupportedRouteException
 * naming the unsupported method and path.
 */
final class FakeCustd
{
    private readonly FakeCustdConfig $config;
    private string $activeKid;

    /** @var array<string, \OpenSSLAsymmetricKey> */
    private array $keys = [];

    /** @var array<string, string> token => subject */
    private array $tokens = [];

    /** @var array<string, FakePerson> */
    private array $people = [];

    /** @var list<array<string, mixed>> */
    private array $roles = [];

    /** @var array<string, FakeStoredFile> keyed by "$orgId\0$fileId" */
    private array $files = [];

    /** @var array<string, array{file: string, disposition: string}> By grant token; file is "$orgId\0$fileId". */
    private array $downloadGrants = [];

    /** @var array<string, int> */
    private array $fileQuotas = [];

    /** @var list<FakeSentNotification> */
    private array $sentNotifications = [];

    /** @var array<string, array<string, mixed>> keyed by "$slug\0$sourceKey" */
    private array $notificationDeliveries = [];

    /** @var array<string, array<string, mixed>> keyed by "$slug\0$templateKey" */
    private array $notificationTemplates = [];

    /** @var list<FakeLiveUpdate> */
    private array $liveUpdates = [];

    /** @var list<array<string, mixed>> */
    private array $realtimeGrants = [];

    /** @var list<array<string, mixed>> */
    private array $auditEvents = [];

    /** @var list<array<string, mixed>> */
    private array $usageFacts = [];

    /** @var list<FakeRecordedRequest> */
    private array $requests = [];

    private int $jwksFetches = 0;
    private int $sequence = 0;
    private readonly FakeSteps2To6Router $steps2To6;

    /** @var \Closure(): int */
    private readonly \Closure $clock;

    public function __construct(?FakeCustdConfig $config = null)
    {
        $this->config = $config ?? new FakeCustdConfig();
        $this->activeKid = 'fake-key-1';
        $this->keys[$this->activeKid] = self::generateRsaKey();
        $clock = $this->config->clock ?? static fn (): float => microtime(true);
        $this->clock = static fn (): int => (int) $clock();
        $this->steps2To6 = new FakeSteps2To6Router($this->clock);
    }

    /** @param array<string, mixed> $member */
    public function addOrgMember(string $organisationId, array $member): void
    {
        $this->steps2To6->addOrgMember($organisationId, $member);
    }

    /**
     * Puts a durable job in a status that only Custd's runner sets, such as `needs_attention`, so a
     * test can retry it.
     */
    public function setJobStatus(string $jobId, string $status): void
    {
        $this->steps2To6->setJobStatus($jobId, $status);
    }

    public function config(): FakeCustdConfig
    {
        return $this->config;
    }

    /**
     * Standard `CUSTD_*` environment variables pointing at this fake.
     *
     * @return array<string, string>
     */
    public function environment(): array
    {
        $apiUrl = rtrim($this->config->apiUrl, '/');

        return [
            'CUSTD_API_URL' => $apiUrl,
            'CUSTD_TOKEN_URL' => $apiUrl . '/oauth/token',
            'CUSTD_API_AUDIENCE' => $this->config->apiAudience,
            'CUSTD_APP_CLIENT_ID' => $this->config->clientId,
            'CUSTD_APP_CLIENT_SECRET' => $this->config->clientSecret,
            'CUSTD_ENVIRONMENT_ID' => $this->config->environmentId,
            'CUSTD_ISSUER' => rtrim($this->config->issuer, '/'),
            'CUSTD_APPLICATION_AUDIENCE' => $this->config->audience,
        ];
    }

    /**
     * Client options wiring CustdClient::fromEnvironment() directly to this fake.
     *
     * @return array<string, mixed>
     */
    public function clientOptions(): array
    {
        return [
            'http_client' => $this->httpClient(),
            'admin_http_client' => $this->adminHttpClient(),
            'oauth_transport' => $this->oauthTransport(),
            'jwks_http_client' => $this->jwksHttpClient(),
        ];
    }

    /** Build a CustdClient wired directly to this in-memory fake. */
    public function client(): CustdClient
    {
        return CustdClient::fromEnvironment($this->environment(), $this->clientOptions());
    }

    /**
     * Build an ApplicationTokenVerifier wired to this fake's JWKS.
     *
     * @param null|callable():int $clock
     */
    public function verifier(?callable $clock = null): ApplicationTokenVerifier
    {
        return new ApplicationTokenVerifier(new ApplicationTokenVerifierConfig(
            issuer: rtrim($this->config->issuer, '/'),
            audience: $this->config->audience,
            environmentId: $this->config->environmentId,
            jwksHttpClient: $this->jwksHttpClient(),
            clock: $clock,
        ));
    }

    public function registerPerson(FakePerson $person): void
    {
        $this->people[$person->subject] = $person;
    }

    public function revokePerson(string $subject, string $reason = 'principal_suspended'): void
    {
        $existing = $this->people[$subject] ?? null;
        $this->people[$subject] = new FakePerson(
            subject: $subject,
            organisationId: $existing !== null ? $existing->organisationId : '',
            role: $existing !== null ? $existing->role : 'member',
            roles: $existing !== null ? $existing->roles : [],
            permissions: $existing !== null ? $existing->permissions : [],
            email: $existing !== null ? $existing->email : '',
            authorized: false,
            revocationReason: $reason,
        );
    }

    /** Replace published JWKS keys with a freshly generated RSA signing key. */
    public function rotateSigningKey(?string $kid = null): string
    {
        $newKid = $kid ?? ('fake-key-' . ($this->nextSeq() + 1));
        $this->keys = [$newKid => self::generateRsaKey()];
        $this->activeKid = $newKid;

        return $newKid;
    }

    /** Sign a real RS256 application access token verifiable by ApplicationTokenVerifier. */
    public function mintToken(FakeTokenOptions $options = new FakeTokenOptions()): string
    {
        $ts = $options->now ?? ($this->clock)();
        $resolvedEnv = $options->environmentId ?? $this->config->environmentId;
        $resolvedIssuer = $options->issuer ?? rtrim($this->config->issuer, '/');
        $resolvedAud = $options->audience ?? [$this->config->audience];
        $primaryAud = is_string($resolvedAud) ? $resolvedAud : ($resolvedAud[0] ?? '');
        $resolvedGroups = $options->groups
            ?? ($primaryAud !== '' ? [ApplicationTokenVerifier::audienceGroup($resolvedEnv, $primaryAud)] : []);

        $person = $this->people[$options->subject] ?? null;
        $resolvedRoles = $options->roles
            ?? ($person !== null ? $person->roles : ($options->role !== '' ? [$options->role] : []));
        $resolvedPermissions = $options->permissions
            ?? ($person !== null ? $person->permissions : []);

        if ($person === null) {
            $this->registerPerson(new FakePerson(
                subject: $options->subject,
                organisationId: $options->organisationId,
                role: $options->role,
                roles: $resolvedRoles,
                permissions: $resolvedPermissions,
                email: $options->subject . '@example.test',
                authorized: true,
            ));
        }

        $ext = array_merge([
            'project_id' => $this->config->projectId,
            'environment_id' => $resolvedEnv,
            'organisation_id' => $options->organisationId,
            'principal_kind' => ApplicationTokenVerifier::APPLICATION_PRINCIPAL_KIND,
            'application_principal_id' => $options->subject,
            'application_role' => $options->role,
            'application_roles' => $resolvedRoles,
            'permissions' => $resolvedPermissions,
            'groups' => $resolvedGroups,
            'token_purpose' => ApplicationTokenVerifier::APPLICATION_ACCESS_TOKEN_PURPOSE,
        ], $options->extraExt);

        $claims = [
            'iss' => $resolvedIssuer,
            'sub' => $options->subject,
            'aud' => $resolvedAud,
            'iat' => $ts,
            'nbf' => $options->notBefore ?? $ts,
            'exp' => $ts + $options->expiresInSeconds,
            'ext' => $ext,
        ];
        if ($options->acr !== '') {
            $claims['acr'] = $options->acr;
        }
        if ($options->amr !== null) {
            $claims['amr'] = $options->amr;
        }
        if ($options->authTime !== null) {
            $claims['auth_time'] = $options->authTime;
        }
        $claims = array_merge($claims, $options->extraClaims);

        $kid = $options->kid ?? $this->activeKid;
        $header = ['alg' => 'RS256', 'kid' => $kid, 'typ' => 'JWT'];
        $signingInput = self::base64UrlEncode(json_encode($header, JSON_THROW_ON_ERROR))
            . '.'
            . self::base64UrlEncode(json_encode($claims, JSON_THROW_ON_ERROR));

        $signature = '';
        $ok = openssl_sign($signingInput, $signature, $this->keys[$this->activeKid], OPENSSL_ALGO_SHA256);
        if (!$ok) {
            throw new \RuntimeException('custd fake: openssl_sign failed');
        }
        $token = $signingInput . '.' . self::base64UrlEncode($signature);
        $this->tokens[$token] = $options->subject;

        return $token;
    }

    /** @return list<FakeRecordedRequest> */
    public function requests(): array
    {
        return $this->requests;
    }

    /** @return list<FakeSentNotification> */
    public function sentNotifications(): array
    {
        return $this->sentNotifications;
    }

    /** @return list<FakeLiveUpdate> */
    public function liveUpdates(): array
    {
        return $this->liveUpdates;
    }

    /** @return list<array<string, mixed>> */
    public function realtimeGrants(): array
    {
        return $this->realtimeGrants;
    }

    /** @return list<array<string, mixed>> */
    public function auditEvents(): array
    {
        return $this->auditEvents;
    }

    /** @return list<array<string, mixed>> */
    public function usageFacts(): array
    {
        return $this->usageFacts;
    }

    /** @return array<string, FakePerson> */
    public function people(): array
    {
        return $this->people;
    }

    public function jwksFetches(): int
    {
        return $this->jwksFetches;
    }

    /**
     * @return callable(string):array{status:int, body:string}
     */
    public function jwksHttpClient(): callable
    {
        return function (string $url): array {
            $this->jwksFetches++;
            $path = (string) (parse_url($url, PHP_URL_PATH) ?: '/');
            $this->requests[] = new FakeRecordedRequest('GET', $url, $path, ['accept' => 'application/json'], null);

            return [
                'status' => 200,
                'body' => json_encode($this->jwksPayload(), JSON_THROW_ON_ERROR),
            ];
        };
    }

    /**
     * @return callable(string, array<string, mixed>):array<string, mixed>
     */
    public function oauthTransport(): callable
    {
        return function (string $tokenUrl, array $form): array {
            $path = (string) (parse_url($tokenUrl, PHP_URL_PATH) ?: '/');
            $this->requests[] = new FakeRecordedRequest(
                'POST',
                $tokenUrl,
                $path,
                ['content-type' => 'application/x-www-form-urlencoded'],
                $form,
            );

            return [
                'access_token' => 'fake-machine-token-' . $this->nextSeq(),
                'token_type' => 'Bearer',
                'expires_in' => 3600,
            ];
        };
    }

    /**
     * @return callable(string, array<string, mixed>|string, string, array<string, string>, string):array{status:int, body:string, headers:array<string, string>}
     */
    public function httpClient(): callable
    {
        return function (
            string $url,
            array|string $payload,
            string $token,
            array $headers = [],
            string $method = 'POST',
        ): array {
            return $this->handleRequest($method, $url, $payload, $token, $headers);
        };
    }

    /**
     * @return callable(string, string, array<string, mixed>|string|null, string, array<string, string>):array{status:int, body:string, headers:array<string, string>}
     */
    public function adminHttpClient(): callable
    {
        return function (
            string $method,
            string $url,
            array|string|null $body,
            string $token,
            array $headers = [],
        ): array {
            return $this->handleRequest($method, $url, $body, $token, $headers);
        };
    }

    /**
     * @param array<string, mixed>|string|null $body
     * @param array<string, string> $headers
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    public function handleRequest(
        string $method,
        string $url,
        array|string|null $body,
        string $token,
        array $headers = [],
    ): array {
        $upper = strtoupper($method);
        $path = (string) (parse_url($url, PHP_URL_PATH) ?: '/');
        $queryString = (string) (parse_url($url, PHP_URL_QUERY) ?: '');
        /** @var array<string, mixed> $query */
        $query = [];
        parse_str($queryString, $query);

        $lowerHeaders = [];
        foreach ($headers as $name => $value) {
            $lowerHeaders[strtolower($name)] = $value;
        }
        if ($token !== '' && !isset($lowerHeaders['authorization'])) {
            $lowerHeaders['authorization'] = 'Bearer ' . $token;
        }
        $this->requests[] = new FakeRecordedRequest($upper, $url, $path, $lowerHeaders, $body);

        if (self::refusesApplicationUser($path, $lowerHeaders['authorization'] ?? '')) {
            return self::problemResponse(401, 'unauthorized', 'caller token is invalid or withdrawn');
        }
        if ($upper === 'GET' && $path === '/.well-known/jwks.json') {
            $this->jwksFetches++;

            return self::jsonResponse(200, $this->jwksPayload());
        }
        if ($upper === 'POST' && $path === '/oauth/authority-check') {
            return $this->handleAuthorityCheck($body);
        }

        $response = $this->handleFiles($upper, $path, $query, $body, $lowerHeaders)
            ?? $this->handleNotifications($upper, $path, $body)
            ?? $this->handleRealtime($upper, $path, $body)
            ?? $this->handleAppWritesAndAuthority($upper, $path, $body)
            ?? $this->handleRolesAndPrincipals($upper, $path, $body)
            ?? $this->steps2To6->handle($upper, $path, $query, $body, $this->auditEvents);

        if ($response !== null) {
            return $response;
        }

        throw new FakeCustdUnsupportedRouteException($upper, $path);
    }

    /** Mirrors real Custd: these routes refuse an app user's own token and accept only a server credential. */
    private static function refusesApplicationUser(string $path, string $authorization): bool
    {
        $parts = explode('.', $authorization);
        if (preg_match('#^/(api/v1/admin|v1/notifications|api/v1/processing)/#', $path) !== 1 || count($parts) !== 3) {
            return false;
        }
        $claims = json_decode((string) base64_decode(strtr($parts[1], '-_', '+/'), true), true);

        return is_array($claims)
            && is_array($claims['ext'] ?? null)
            && ($claims['ext']['principal_kind'] ?? null) === 'application';
    }

    /**
     * @return array{keys:list<array<string, string>>}
     */
    private function jwksPayload(): array
    {
        $jwks = [];
        foreach ($this->keys as $kid => $key) {
            $details = openssl_pkey_get_details($key);
            if (!is_array($details) || !is_array($details['rsa'] ?? null)) {
                throw new \RuntimeException('custd fake: failed to read RSA public key details');
            }
            $jwks[] = [
                'kty' => 'RSA',
                'kid' => $kid,
                'use' => 'sig',
                'alg' => 'RS256',
                'n' => self::base64UrlEncode((string) $details['rsa']['n']),
                'e' => self::base64UrlEncode((string) $details['rsa']['e']),
            ];
        }

        return ['keys' => $jwks];
    }

    /**
     * @param array<string, mixed>|string|null $body
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    private function handleAuthorityCheck(array|string|null $body): array
    {
        $token = is_array($body) && is_string($body['accessToken'] ?? null) ? $body['accessToken'] : '';
        $subject = $this->tokens[$token] ?? null;
        if ($subject === null) {
            return self::jsonResponse(200, ['authorized' => false, 'reason' => 'token_unknown']);
        }
        $person = $this->people[$subject] ?? null;
        if ($person === null || !$person->authorized) {
            return self::jsonResponse(200, [
                'authorized' => false,
                'reason' => $person !== null ? $person->revocationReason : 'principal_not_found',
            ]);
        }

        return self::jsonResponse(200, ['authorized' => true, 'reason' => 'ok']);
    }

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed>|string|null $body
     * @param array<string, string> $headers
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleFiles(
        string $method,
        string $path,
        array $query,
        array|string|null $body,
        array $headers,
    ): ?array {
        if ($method === 'GET' && preg_match('#^/api/v1/files/downloads/([^/]+)\z#', $path, $m) === 1) {
            $grantToken = rawurldecode($m[1]);
            ['file' => $compositeKey, 'disposition' => $disposition] = $this->downloadGrants[$grantToken] ?? ['file' => null, 'disposition' => ''];
            if ($compositeKey === null || !isset($this->files[$compositeKey])) {
                return self::problemResponse(404, 'not_found', 'download grant not found');
            }
            $stored = $this->files[$compositeKey];

            return [
                'status' => 200,
                'body' => $stored->bytes,
                'headers' => [
                    'content-type' => (string) $stored->record['declaredContentType'],
                    'content-disposition' => self::contentDisposition($disposition, (string) $stored->record['originalFilename']),
                ],
            ];
        }

        if (preg_match('#^/api/v1/files/organisations/([^/]+)/files\z#', $path, $m) === 1) {
            $orgId = rawurldecode($m[1]);
            if ($method === 'POST') {
                $bytes = is_string($body) ? $body : '';
                $idemKey = $headers['idempotency-key'] ?? null;
                if ($idemKey !== null && $idemKey !== '') {
                    foreach ($this->files as $stored) {
                        if ($stored->record['organisationId'] === $orgId && $stored->idempotencyKey === $idemKey) {
                            return self::jsonResponse(200, $stored->record);
                        }
                    }
                }
                $fileId = self::uuidV4();
                $nowIso = $this->isoTime();
                $filename = is_string($query['filename'] ?? null) && $query['filename'] !== ''
                    ? $query['filename']
                    : 'file-' . $this->nextSeq() . '.bin';
                $contentType = is_string($query['declaredContentType'] ?? null) && $query['declaredContentType'] !== ''
                    ? $query['declaredContentType']
                    : 'application/octet-stream';
                $profile = is_string($query['profile'] ?? null) && $query['profile'] !== ''
                    ? $query['profile']
                    : 'default';
                $record = [
                    'fileId' => $fileId,
                    'companyId' => $this->config->companyId,
                    'projectId' => $this->config->projectId,
                    'environmentId' => $this->config->environmentId,
                    'organisationId' => $orgId,
                    'profile' => $profile,
                    'originalFilename' => $filename,
                    'declaredContentType' => $contentType,
                    'detectedContentType' => $contentType,
                    'byteSize' => strlen($bytes),
                    'sha256Hex' => hash('sha256', $bytes),
                    'currentVersionId' => self::uuidV4(),
                    'createdBySubject' => $this->config->clientId,
                    'createdAt' => $nowIso,
                    'updatedAt' => $nowIso,
                ];
                $this->files[$orgId . "\0" . $fileId] = new FakeStoredFile($record, $bytes, $idemKey);

                return self::jsonResponse(201, $record);
            }
            if ($method === 'GET') {
                $profileFilter = is_string($query['profile'] ?? null) ? $query['profile'] : '';
                $matching = [];
                foreach ($this->files as $stored) {
                    if ($stored->record['organisationId'] !== $orgId) {
                        continue;
                    }
                    if ($profileFilter !== '' && $stored->record['profile'] !== $profileFilter) {
                        continue;
                    }
                    $matching[] = $stored->record;
                }

                return self::jsonResponse(200, ['files' => $matching, 'total' => count($matching)]);
            }
        }

        if ($method === 'POST' && preg_match('#^/api/v1/files/organisations/([^/]+)/files/lookup-idempotency\z#', $path, $m) === 1) {
            $orgId = rawurldecode($m[1]);
            $keys = is_array($body) && is_array($body['idempotencyKeys'] ?? null) ? $body['idempotencyKeys'] : [];
            $keySet = [];
            foreach ($keys as $k) {
                if (is_string($k)) {
                    $keySet[$k] = true;
                }
            }
            $matches = [];
            foreach ($this->files as $stored) {
                if ($stored->record['organisationId'] === $orgId && $stored->idempotencyKey !== null && isset($keySet[$stored->idempotencyKey])) {
                    $matches[] = ['idempotencyKey' => $stored->idempotencyKey, 'file' => $stored->record];
                }
            }

            return self::jsonResponse(200, ['matches' => $matches]);
        }

        if ($method === 'PUT' && preg_match('#^/api/v1/files/organisations/([^/]+)/files/([^/]+)/content\z#', $path, $m) === 1) {
            $compositeKey = rawurldecode($m[1]) . "\0" . rawurldecode($m[2]);
            $stored = $this->files[$compositeKey] ?? null;
            if ($stored === null) {
                return self::problemResponse(404, 'not_found', 'file not found');
            }
            $bytes = is_string($body) ? $body : '';
            $stored->bytes = $bytes;
            $stored->record['byteSize'] = strlen($bytes);
            $stored->record['sha256Hex'] = hash('sha256', $bytes);
            $stored->record['currentVersionId'] = self::uuidV4();
            $stored->record['updatedAt'] = $this->isoTime();

            return self::jsonResponse(200, $stored->record);
        }

        if ($method === 'POST' && preg_match('#^/api/v1/files/organisations/([^/]+)/files/([^/]+)/grants\z#', $path, $m) === 1) {
            $compositeKey = rawurldecode($m[1]) . "\0" . rawurldecode($m[2]);
            if (!isset($this->files[$compositeKey])) {
                return self::problemResponse(404, 'not_found', 'file not found');
            }
            $grantToken = 'fake-grant-' . $this->nextSeq() . '-' . bin2hex(random_bytes(8));
            $disposition = is_array($body) && is_string($body['disposition'] ?? null)
                ? $body['disposition']
                : 'attachment';
            $this->downloadGrants[$grantToken] = ['file' => $compositeKey, 'disposition' => $disposition];
            $expiresAt = $this->isoTime(300);

            return self::jsonResponse(201, [
                'grantToken' => $grantToken,
                'downloadUrl' => rtrim($this->config->apiUrl, '/') . '/api/v1/files/downloads/' . $grantToken,
                'disposition' => $disposition,
                'expiresAt' => $expiresAt,
            ]);
        }

        if (preg_match('#^/api/v1/files/organisations/([^/]+)/files/([^/]+)\z#', $path, $m) === 1) {
            $compositeKey = rawurldecode($m[1]) . "\0" . rawurldecode($m[2]);
            if ($method === 'GET') {
                $stored = $this->files[$compositeKey] ?? null;
                if ($stored === null) {
                    return self::problemResponse(404, 'not_found', 'file not found');
                }

                return self::jsonResponse(200, $stored->record);
            }
            if ($method === 'DELETE') {
                if (!isset($this->files[$compositeKey])) {
                    return self::problemResponse(404, 'not_found', 'file not found');
                }
                unset($this->files[$compositeKey]);

                return ['status' => 204, 'body' => '', 'headers' => []];
            }
        }

        if (preg_match('#^/api/v1/files/organisations/([^/]+)/(usage|quota)\z#', $path, $m) === 1) {
            $orgId = rawurldecode($m[1]);
            $kind = $m[2];
            if ($kind === 'quota' && $method === 'PUT' && is_array($body) && is_int($body['quotaBytes'] ?? null)) {
                $this->fileQuotas[$orgId] = $body['quotaBytes'];
            }
            if (($kind === 'usage' && $method === 'GET') || ($kind === 'quota' && $method === 'PUT')) {
                $used = 0;
                $count = 0;
                foreach ($this->files as $stored) {
                    if ($stored->record['organisationId'] === $orgId) {
                        $used += strlen($stored->bytes);
                        $count++;
                    }
                }

                return self::jsonResponse(200, [
                    'organisationId' => $orgId,
                    'usedBytes' => $used,
                    'fileCount' => $count,
                    'quotaBytes' => $this->fileQuotas[$orgId] ?? (100 * 1024 * 1024),
                    'packageMinBytes' => 1024 * 1024,
                    'packageMaxBytes' => 10 * 1024 * 1024 * 1024,
                ]);
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed>|string|null $body
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleNotifications(string $method, string $path, array|string|null $body): ?array
    {
        if ($method === 'POST' && is_array($body) && preg_match('#^/v1/notifications/environments/([^/]+)/send\z#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $sourceKey = is_string($body['sourceKey'] ?? null) && $body['sourceKey'] !== ''
                ? $body['sourceKey']
                : 'src-' . $this->nextSeq();
            $defaultChannel = (is_string($body['recipientPhone'] ?? null) && $body['recipientPhone'] !== '' && (!is_string($body['recipientEmail'] ?? null) || $body['recipientEmail'] === ''))
                ? 'sms'
                : 'email';
            $channel = is_string($body['channel'] ?? null) ? $body['channel'] : $defaultChannel;
            $templateKey = is_string($body['templateKey'] ?? null) ? $body['templateKey'] : 'default';
            $templateVersion = is_int($body['templateVersion'] ?? null) ? $body['templateVersion'] : 1;
            $scheduledAt = is_string($body['scheduledAt'] ?? null) ? $body['scheduledAt'] : null;
            $state = $scheduledAt !== null ? 'scheduled' : 'queued';
            $messageUuid = self::uuidV4();
            $deliveryUuid = self::uuidV4();
            $nowIso = $this->isoTime();

            $result = [
                'messageUuid' => $messageUuid,
                'deliveryUuid' => $deliveryUuid,
                'sourceKey' => $sourceKey,
                'channel' => $channel,
                'templateKey' => $templateKey,
                'templateVersion' => $templateVersion,
                'state' => $state,
            ];
            if ($scheduledAt !== null) {
                $result['scheduledAt'] = $scheduledAt;
            }

            $this->sentNotifications[] = new FakeSentNotification(
                slug: $envId,
                sourceKey: $sourceKey,
                channel: $channel,
                templateKey: $templateKey,
                messageUuid: $messageUuid,
                deliveryUuid: $deliveryUuid,
                state: $state,
                payload: $body,
            );
            $this->notificationDeliveries[$envId . "\0" . $sourceKey] = [
                'messageUuid' => $messageUuid,
                'deliveryUuid' => $deliveryUuid,
                'sourceKey' => $sourceKey,
                'environmentId' => $envId,
                'channel' => $channel,
                'state' => $state,
                'attemptCount' => 0,
                'createdAt' => $nowIso,
                'updatedAt' => $nowIso,
                'attempts' => [],
            ];

            return self::jsonResponse(202, $result);
        }

        if ($method === 'GET' && preg_match('#^/v1/notifications/environments/([^/]+)/deliveries/([^/]+)\z#', $path, $m) === 1) {
            $key = rawurldecode($m[1]) . "\0" . rawurldecode($m[2]);
            $delivery = $this->notificationDeliveries[$key] ?? null;
            if ($delivery === null) {
                return self::problemResponse(404, 'not_found', 'notification delivery not found');
            }

            return self::jsonResponse(200, $delivery);
        }

        if ($method === 'POST' && is_array($body) && preg_match('#^/v1/notifications/environments/([^/]+)/cancel\z#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $sourceKey = is_string($body['sourceKey'] ?? null) ? $body['sourceKey'] : '';
            $key = $envId . "\0" . $sourceKey;
            if (!isset($this->notificationDeliveries[$key])) {
                return self::problemResponse(404, 'not_found', 'notification delivery not found');
            }
            $this->notificationDeliveries[$key]['state'] = 'cancelled';
            $cancelledAt = $this->isoTime();
            $this->notificationDeliveries[$key]['cancelledAt'] = $cancelledAt;

            return self::jsonResponse(200, [
                'messageUuid' => $this->notificationDeliveries[$key]['messageUuid'],
                'deliveryUuid' => $this->notificationDeliveries[$key]['deliveryUuid'],
                'sourceKey' => $sourceKey,
                'state' => 'cancelled',
                'cancelledAt' => $cancelledAt,
            ]);
        }

        if (preg_match('#^/v1/notifications/environments/([^/]+)/captured-messages\z#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            if ($method === 'GET') {
                $messages = [];
                $nowIso = $this->isoTime();
                $expiresIso = $this->isoTime(86400);
                foreach ($this->sentNotifications as $item) {
                    if ($item->slug !== $envId) {
                        continue;
                    }
                    $recipient = is_string($item->payload['recipientEmail'] ?? null)
                        ? $item->payload['recipientEmail']
                        : (is_string($item->payload['recipientPhone'] ?? null) ? $item->payload['recipientPhone'] : '');
                    $messages[] = [
                        'id' => $item->messageUuid,
                        'environmentId' => $envId,
                        'channel' => $item->channel,
                        'recipient' => $recipient,
                        'templateKey' => $item->templateKey,
                        'sourceKey' => $item->sourceKey,
                        'createdAt' => $nowIso,
                        'expiresAt' => $expiresIso,
                    ];
                }

                return self::jsonResponse(200, ['messages' => $messages]);
            }
            if ($method === 'DELETE') {
                $kept = [];
                $deleted = 0;
                foreach ($this->sentNotifications as $item) {
                    if ($item->slug === $envId) {
                        $deleted++;
                        continue;
                    }
                    $kept[] = $item;
                }
                $this->sentNotifications = $kept;

                return self::jsonResponse(200, ['deletedCount' => $deleted]);
            }
        }

        if ($method === 'GET' && preg_match('#^/v1/notifications/environments/([^/]+)/captured-messages/([^/]+)\z#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $msgId = rawurldecode($m[2]);
            foreach ($this->sentNotifications as $item) {
                if ($item->slug === $envId && $item->messageUuid === $msgId) {
                    $recipient = is_string($item->payload['recipientEmail'] ?? null)
                        ? $item->payload['recipientEmail']
                        : (is_string($item->payload['recipientPhone'] ?? null) ? $item->payload['recipientPhone'] : '');

                    return self::jsonResponse(200, [
                        'id' => $item->messageUuid,
                        'environmentId' => $envId,
                        'channel' => $item->channel,
                        'recipient' => $recipient,
                        'templateKey' => $item->templateKey,
                        'sourceKey' => $item->sourceKey,
                        'createdAt' => $this->isoTime(),
                        'expiresAt' => $this->isoTime(86400),
                    ]);
                }
            }

            return self::problemResponse(404, 'not_found', 'captured message not found');
        }

        if (preg_match('#^/v1/notifications/environments/([^/]+)/templates\z#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            if ($method === 'POST' && is_array($body)) {
                $templateKey = is_string($body['templateKey'] ?? null) ? $body['templateKey'] : 'tpl-' . $this->nextSeq();
                $tpl = [
                    'id' => self::uuidV4(),
                    'projectId' => $this->config->projectId,
                    'environmentId' => $envId,
                    'templateKey' => $templateKey,
                    'version' => 1,
                    'channel' => is_string($body['channel'] ?? null) ? $body['channel'] : 'email',
                    'subjectTemplate' => is_string($body['subjectTemplate'] ?? null) ? $body['subjectTemplate'] : '',
                    'bodyTemplate' => is_string($body['bodyTemplate'] ?? null) ? $body['bodyTemplate'] : '',
                    'declaredVariables' => is_array($body['declaredVariables'] ?? null) ? $body['declaredVariables'] : [],
                    'digestSha256' => str_repeat('0', 64),
                    'createdAt' => $this->isoTime(),
                ];
                $this->notificationTemplates[$envId . "\0" . $templateKey] = $tpl;

                return self::jsonResponse(201, $tpl);
            }
            if ($method === 'GET') {
                $items = [];
                foreach ($this->notificationTemplates as $tpl) {
                    if ($tpl['environmentId'] === $envId) {
                        $items[] = $tpl;
                    }
                }

                return self::jsonResponse(200, ['templates' => $items]);
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed>|string|null $body
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleRealtime(string $method, string $path, array|string|null $body): ?array
    {
        if ($method === 'POST' && is_array($body) && preg_match('#^/api/v1/realtime/environments/([^/]+)/changes\z#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $changes = is_array($body['changes'] ?? null) ? $body['changes'] : [];
            $accepted = 0;
            foreach ($changes as $change) {
                if (is_array($change)) {
                    $this->liveUpdates[] = new FakeLiveUpdate(
                        slug: $envId,
                        channel: is_string($change['channel'] ?? null) ? $change['channel'] : '',
                        revision: is_int($change['revision'] ?? null) ? $change['revision'] : 0,
                    );
                    $accepted++;
                }
            }

            return self::jsonResponse(202, ['accepted' => $accepted]);
        }

        if ($method === 'POST' && is_array($body) && preg_match('#^/api/v1/realtime/environments/([^/]+)/grants\z#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $ttl = is_int($body['ttlSeconds'] ?? null) ? $body['ttlSeconds'] : 300;
            $grant = [
                'token' => 'fake-rt-grant-' . $this->nextSeq() . '-' . bin2hex(random_bytes(8)),
                'expiresAt' => $this->isoTime($ttl),
            ];
            $this->realtimeGrants[] = array_merge(['slug' => $envId, 'channels' => $body['channels'] ?? []], $grant);

            return self::jsonResponse(200, $grant);
        }

        if ($method === 'GET' && preg_match('#^/api/v1/realtime/environments/([^/]+)/status\z#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $count = 0;
            foreach ($this->liveUpdates as $update) {
                if ($update->slug === $envId) {
                    $count++;
                }
            }

            return self::jsonResponse(200, [
                'state' => $count > 0 ? 'live' : 'idle',
                'accepted' => ['lastHour' => $count, 'last24Hours' => $count],
                'rateLimited' => ['lastHour' => 0, 'last24Hours' => 0],
                'refused' => ['lastHour' => 0, 'last24Hours' => 0],
                'connections' => 0,
                'subscriptions' => 0,
                'limits' => [
                    'changesPerBatch' => 100,
                    'publishRatePerApp' => 50,
                    'publishBurstPerApp' => 100,
                    'publishRatePerTenant' => 200,
                    'grantRatePerApp' => 50,
                    'channelsPerGrant' => 16,
                    'minGrantTtlSeconds' => 60,
                    'maxGrantTtlSeconds' => 900,
                    'maxChannelSubscriptions' => 100,
                ],
            ]);
        }

        if ($method === 'GET' && preg_match('#^/api/v1/processing/environments/([^/]+)/status\z#', $path, $m) === 1) {
            return self::jsonResponse(200, [
                'environmentId' => rawurldecode($m[1]),
                'status' => 'ready',
                'workerCount' => 1,
            ]);
        }

        return null;
    }

    /**
     * @param array<string, mixed>|string|null $body
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleAppWritesAndAuthority(string $method, string $path, array|string|null $body): ?array
    {
        if ($method === 'POST' && is_array($body) && preg_match('#^/api/v1/admin/(?:apps|environments)/([^/]+)/audit-events\z#', $path, $m) === 1) {
            $slug = rawurldecode($m[1]);
            $events = is_array($body['events'] ?? null) ? $body['events'] : [];
            $seen = [];
            foreach ($this->auditEvents as $existing) {
                if (($existing['slug'] ?? '') === $slug && is_string($existing['eventId'] ?? null)) {
                    $seen[$existing['eventId']] = true;
                }
            }
            $recorded = 0;
            $duplicates = 0;
            foreach ($events as $event) {
                if (!is_array($event)) {
                    continue;
                }
                $eventId = is_string($event['eventId'] ?? null) ? $event['eventId'] : '';
                if ($eventId !== '' && isset($seen[$eventId])) {
                    $duplicates++;
                    continue;
                }
                if ($eventId !== '') {
                    $seen[$eventId] = true;
                }
                $this->auditEvents[] = array_merge(['slug' => $slug], $event);
                $recorded++;
            }

            return self::jsonResponse(202, ['recorded' => $recorded, 'duplicates' => $duplicates]);
        }

        if ($method === 'POST' && is_array($body) && preg_match('#^/api/v1/admin/(?:apps|environments)/([^/]+)/usage\z#', $path, $m) === 1) {
            $slug = rawurldecode($m[1]);
            $facts = is_array($body['facts'] ?? null) ? $body['facts'] : [];
            $recorded = 0;
            foreach ($facts as $fact) {
                if (is_array($fact)) {
                    $this->usageFacts[] = array_merge(['slug' => $slug], $fact);
                    $recorded++;
                }
            }

            return self::jsonResponse(202, ['recorded' => $recorded, 'duplicates' => 0]);
        }

        if ($method === 'POST' && is_array($body) && preg_match('#^/api/v1/admin/(?:apps|environments)/([^/]+)/principal-authority\z#', $path, $m) === 1) {
            $subject = is_string($body['principalId'] ?? null)
                ? $body['principalId']
                : (is_string($body['applicationPrincipalId'] ?? null) ? $body['applicationPrincipalId'] : '');
            $person = $this->people[$subject] ?? null;
            if ($person === null || !$person->authorized) {
                return self::jsonResponse(200, [
                    'authorized' => false,
                    'reason' => $person !== null ? $person->revocationReason : 'principal_not_found',
                ]);
            }

            return self::jsonResponse(200, ['authorized' => true, 'reason' => 'ok']);
        }

        return null;
    }

    /**
     * @param array<string, mixed>|string|null $body
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleRolesAndPrincipals(string $method, string $path, array|string|null $body): ?array
    {
        if (preg_match('#^/api/v1/admin/auth-projects/([^/]+)/environments/([^/]+)/roles\z#', $path, $m) === 1) {
            $projectId = rawurldecode($m[1]);
            $envId = rawurldecode($m[2]);
            if ($method === 'GET') {
                return self::jsonResponse(200, [
                    'projectId' => $projectId,
                    'environmentId' => $envId,
                    'roles' => $this->roles,
                ]);
            }
            if ($method === 'POST' && is_array($body)) {
                $nowIso = $this->isoTime();
                $entry = [
                    'id' => self::uuidV4(),
                    'environmentId' => $envId,
                    'slug' => is_string($body['slug'] ?? null) ? $body['slug'] : 'role-' . $this->nextSeq(),
                    'name' => is_string($body['name'] ?? null) ? $body['name'] : 'Role',
                    'isSystem' => false,
                    'permissions' => is_array($body['permissions'] ?? null) ? array_values($body['permissions']) : [],
                    'createdAt' => $nowIso,
                ];
                if (is_string($body['organisationId'] ?? null) && $body['organisationId'] !== '') {
                    $entry['organisationId'] = $body['organisationId'];
                }
                $this->roles[] = $entry;

                return self::jsonResponse(201, $entry);
            }
        }

        if ($method === 'GET' && preg_match('#^/api/v1/admin/auth-projects/[^/]+/environments/[^/]+/principals\z#', $path) === 1) {
            $principals = [];
            foreach ($this->people as $person) {
                $principals[] = [
                    'applicationPrincipalId' => $person->subject,
                    'email' => $person->email,
                    'status' => $person->authorized ? 'active' : 'suspended',
                ];
            }

            return self::jsonResponse(200, ['principals' => $principals]);
        }

        return null;
    }

    private static function generateRsaKey(): \OpenSSLAsymmetricKey
    {
        $key = openssl_pkey_new([
            'private_key_bits' => 2048,
            'private_key_type' => OPENSSL_KEYTYPE_RSA,
        ]);
        if (!$key instanceof \OpenSSLAsymmetricKey) {
            throw new \RuntimeException('custd fake: failed to generate RSA keypair');
        }

        return $key;
    }

    private static function base64UrlEncode(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }

    private function isoTime(int $secondsAhead = 0): string
    {
        return gmdate('Y-m-d\TH:i:s\Z', ($this->clock)() + $secondsAhead);
    }

    private static function uuidV4(): string
    {
        $data = random_bytes(16);
        $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
        $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
    }

    private function nextSeq(): int
    {
        $this->sequence++;

        return $this->sequence;
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    private static function jsonResponse(int $status, array $payload): array
    {
        return [
            'status' => $status,
            'body' => json_encode($payload, JSON_THROW_ON_ERROR),
            'headers' => ['content-type' => 'application/json'],
        ];
    }

    /**
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    private static function problemResponse(int $status, string $code, string $detail): array
    {
        return [
            'status' => $status,
            'body' => json_encode([
                'status' => $status,
                'code' => $code,
                'title' => $code,
                'detail' => $detail,
            ], JSON_THROW_ON_ERROR),
            'headers' => ['content-type' => 'application/problem+json'],
        ];
    }

    /** The header as Custd's files API writes it (RFC 6266): plain, quoted, or percent-encoded UTF-8. */
    private static function contentDisposition(string $disposition, string $filename): string
    {
        if (preg_match('/[^\t -~]/', $filename) === 1) {
            $encoded = strtr(rawurlencode($filename), [
                '%21' => '!', '%23' => '#', '%24' => '$', '%26' => '&', '%2B' => '+',
                '%5E' => '^', '%60' => '`', '%7B' => '{', '%7C' => '|', '%7D' => '}',
            ]);

            return "{$disposition}; filename*=utf-8''{$encoded}";
        }
        if (preg_match('/^[\w!#$%&\'*+.^`{|}~-]+\z/', $filename) !== 1) {
            $filename = '"' . addcslashes($filename, '"\\') . '"';
        }

        return "{$disposition}; filename={$filename}";
    }
}
