<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * Checks Custd application access tokens offline against the issuer's published RSA signing keys.
 *
 * Uses ext-openssl with DER-encoded SubjectPublicKeyInfo built directly from JWK `n`/`e`.
 * Use CustdClient::checkApplicationAuthority() when a withdrawal must take effect before expiry.
 */
final class ApplicationTokenVerifier
{
    public const APPLICATION_ACCESS_TOKEN_PURPOSE = 'application_access';
    public const APPLICATION_PRINCIPAL_KIND = 'application';
    public const APPLICATION_GROUP_PREFIX = 'custd-group-';
    public const APPLICATION_AUDIENCE_SLUG_MAX = 48;
    public const APPLICATION_TOKEN_MAX_BYTES = 16384;
    public const MIN_KEYS_REFETCH_SECONDS = 3;
    public const KEYS_FETCH_TIMEOUT_SECONDS = 5;
    private const JWKS_MAX_BYTES = 1048576;

    private string $issuer;
    private string $audience;
    private string $environmentId;
    private string $requiredGroup;
    private string $jwksUrl;
    private int $keyRefreshIntervalSeconds;
    private int $leewaySeconds;
    /** @var null|callable(string):array{status:int, body:string} */
    private mixed $jwksHttpClient;
    /** @var callable():int */
    private mixed $clock;

    /** @var array<string, string>|null Map of kid => PEM public key. */
    private ?array $keys = null;
    private int $loadedAt = 0;
    private ?int $attemptedAt = null;
    private ?ApplicationTokenKeysUnavailableException $fetchError = null;

    public function __construct(ApplicationTokenVerifierConfig $config)
    {
        $issuer = rtrim(trim($config->issuer), '/');
        $audience = trim($config->audience);
        $environmentId = strtolower(trim($config->environmentId));
        if ($issuer === '' || $audience === '' || $environmentId === '') {
            throw new \InvalidArgumentException(
                'custd: application token verifier requires issuer, audience and environmentId'
            );
        }

        $jwksUrl = trim((string) ($config->jwksUrl ?? ''));
        if ($jwksUrl === '') {
            $jwksUrl = $issuer . '/.well-known/jwks.json';
        }
        if (!self::isSecureOrLocalHttp($issuer) || !self::isSecureOrLocalHttp($jwksUrl)) {
            throw new \InvalidArgumentException(
                'custd: issuer and JWKS URL must use https unless they target localhost'
            );
        }

        $leeway = $config->leewaySeconds > 0
            ? $config->leewaySeconds
            : ApplicationTokenVerifierConfig::DEFAULT_LEEWAY_SECONDS;
        if ($leeway > ApplicationTokenVerifierConfig::MAX_LEEWAY_SECONDS) {
            throw new \InvalidArgumentException(sprintf(
                'custd: application token leeway must be at most %ds',
                ApplicationTokenVerifierConfig::MAX_LEEWAY_SECONDS,
            ));
        }

        $this->issuer = $issuer;
        $this->audience = $audience;
        $this->environmentId = $environmentId;
        $this->requiredGroup = self::audienceGroup($environmentId, $audience);
        $this->jwksUrl = $jwksUrl;
        $this->keyRefreshIntervalSeconds = $config->keyRefreshIntervalSeconds > 0
            ? $config->keyRefreshIntervalSeconds
            : ApplicationTokenVerifierConfig::DEFAULT_KEY_REFRESH_INTERVAL_SECONDS;
        $this->leewaySeconds = $leeway;
        $this->jwksHttpClient = is_callable($config->jwksHttpClient) ? $config->jwksHttpClient : null;
        $this->clock = is_callable($config->clock) ? $config->clock : static fn (): int => time();
    }

    public function issuer(): string
    {
        return $this->issuer;
    }

    public function audience(): string
    {
        return $this->audience;
    }

    public function environmentId(): string
    {
        return $this->environmentId;
    }

    public function requiredGroup(): string
    {
        return $this->requiredGroup;
    }

    /**
     * Derive the Custd audience group for one environment and audience.
     *
     * Matches Custd's derivation: `custd-group-<lower(env)>-<slug>`, where an audience over
     * 48 characters is shortened and suffixed with `-` plus the first 8 lowercase hex chars of SHA-256.
     */
    public static function audienceGroup(string $environmentId, string $audience): string
    {
        $slug = $audience;
        if (strlen($audience) > self::APPLICATION_AUDIENCE_SLUG_MAX) {
            $hash = substr(hash('sha256', $audience), 0, 8);
            $slug = trim(substr($audience, 0, self::APPLICATION_AUDIENCE_SLUG_MAX), '-') . '-' . $hash;
        }

        return self::APPLICATION_GROUP_PREFIX . strtolower($environmentId) . '-' . $slug;
    }

    /**
     * Verify $token's RS256 signature, issuer, audience, expiry, environment, and audience group.
     *
     * @throws ApplicationTokenRefusedException
     * @throws ApplicationTokenKeysUnavailableException
     */
    public function verify(#[\SensitiveParameter] string $token): ApplicationPrincipal
    {
        [$parts, $kid] = self::splitApplicationToken($token);
        $pemKey = $this->resolveKey($kid);
        self::verifyRs256($pemKey, $parts[0] . '.' . $parts[1], $parts[2]);
        $claims = self::decodeClaims($parts[1]);
        $reason = $this->refusalReason($claims);
        if ($reason !== '') {
            throw new ApplicationTokenRefusedException('custd: application token refused: ' . $reason);
        }

        return self::extractPrincipal($claims);
    }

    /**
     * @return array{0:list<string>, 1:string}
     */
    private static function splitApplicationToken(#[\SensitiveParameter] string $token): array
    {
        $trimmed = trim($token);
        if ($trimmed === '' || strlen($trimmed) > self::APPLICATION_TOKEN_MAX_BYTES) {
            throw new ApplicationTokenRefusedException('custd: application token refused: token is empty or too large');
        }
        $parts = explode('.', $trimmed);
        if (count($parts) !== 3) {
            throw new ApplicationTokenRefusedException('custd: application token refused: token is not a signed JWT');
        }
        $rawHeader = self::base64UrlDecode($parts[0]);
        if ($rawHeader === null) {
            throw new ApplicationTokenRefusedException('custd: application token refused: token header is malformed');
        }
        $header = json_decode($rawHeader, true);
        if (!is_array($header)) {
            throw new ApplicationTokenRefusedException('custd: application token refused: token header is malformed');
        }
        $alg = $header['alg'] ?? null;
        $kid = $header['kid'] ?? null;
        if ($alg !== 'RS256' || !is_string($kid) || $kid === '') {
            throw new ApplicationTokenRefusedException('custd: application token refused: token must be RS256 with a key ID');
        }

        return [$parts, $kid];
    }

    private static function verifyRs256(string $pemPublicKey, string $signingInput, string $signatureSegment): void
    {
        $signature = self::base64UrlDecode($signatureSegment);
        if ($signature === null) {
            throw new ApplicationTokenRefusedException('custd: application token refused: token signature is malformed');
        }
        $verified = openssl_verify($signingInput, $signature, $pemPublicKey, OPENSSL_ALGO_SHA256);
        if ($verified !== 1) {
            throw new ApplicationTokenRefusedException('custd: application token refused: token signature is invalid');
        }
    }

    /**
     * @return array<string, mixed>
     */
    private static function decodeClaims(string $payloadSegment): array
    {
        $raw = self::base64UrlDecode($payloadSegment);
        if ($raw === null) {
            throw new ApplicationTokenRefusedException('custd: application token refused: token claims are malformed');
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            throw new ApplicationTokenRefusedException('custd: application token refused: token claims are malformed');
        }

        return $decoded;
    }

    /**
     * @param array<string, mixed> $claims
     */
    private function refusalReason(array $claims): string
    {
        $now = ($this->clock)();
        $iss = $claims['iss'] ?? null;
        if (!is_string($iss) || rtrim($iss, '/') !== $this->issuer) {
            return 'issuer mismatch';
        }
        $audiences = self::parseAudiences($claims['aud'] ?? null);
        if ($audiences !== [$this->audience]) {
            return 'audience mismatch';
        }
        $exp = self::optionalInt($claims['exp'] ?? null);
        if ($exp === null || $exp === 0 || $now > ($exp + $this->leewaySeconds)) {
            return 'token expired';
        }
        $nbf = self::optionalInt($claims['nbf'] ?? null);
        if ($nbf === null || ($nbf !== 0 && ($now + $this->leewaySeconds) < $nbf)) {
            return 'token not yet valid';
        }
        $ext = $claims['ext'] ?? null;
        if (!is_array($ext)) {
            return 'not an application access token';
        }
        if (
            ($ext['principal_kind'] ?? null) !== self::APPLICATION_PRINCIPAL_KIND
            || ($ext['token_purpose'] ?? null) !== self::APPLICATION_ACCESS_TOKEN_PURPOSE
        ) {
            return 'not an application access token';
        }
        $envId = $ext['environment_id'] ?? null;
        if (!is_string($envId) || strcasecmp($envId, $this->environmentId) !== 0) {
            return 'environment mismatch';
        }
        $groups = self::stringList($ext['groups'] ?? null);
        if (!in_array($this->requiredGroup, $groups, true)) {
            return 'audience group missing';
        }
        $subject = $claims['sub'] ?? null;
        $principalId = $ext['application_principal_id'] ?? null;
        $orgId = $ext['organisation_id'] ?? null;
        if (
            !is_string($subject) || $subject === ''
            || !is_string($principalId) || $subject !== $principalId
            || !is_string($orgId) || $orgId === ''
        ) {
            return 'principal incomplete';
        }

        return '';
    }

    /**
     * @param array<string, mixed> $claims
     */
    private static function extractPrincipal(array $claims): ApplicationPrincipal
    {
        /** @var array<string, mixed> $ext */
        $ext = $claims['ext'];
        $amr = self::stringList($claims['amr'] ?? null);
        if ($amr === []) {
            $amr = self::stringList($ext['amr'] ?? null);
        }
        $role = is_string($ext['application_role'] ?? null) ? $ext['application_role'] : '';
        $roles = self::stringList($ext['application_roles'] ?? null);
        if ($roles === []) {
            $roles = self::stringList($claims['application_roles'] ?? null);
        }
        if ($roles === [] && $role !== '') {
            $roles = [$role];
        }
        $permissions = self::stringList($ext['permissions'] ?? null);
        if ($permissions === []) {
            $permissions = self::stringList($claims['permissions'] ?? null);
        }
        $topAcr = is_string($claims['acr'] ?? null) ? $claims['acr'] : '';
        $extAcr = is_string($ext['acr'] ?? null) ? $ext['acr'] : '';
        $acr = $topAcr !== '' ? $topAcr : $extAcr;

        $topAuthTime = self::optionalInt($claims['auth_time'] ?? null) ?? 0;
        $extAuthTime = self::optionalInt($ext['auth_time'] ?? null) ?? 0;
        $authTimeUnix = $topAuthTime > 0 ? $topAuthTime : $extAuthTime;
        $utc = new \DateTimeZone('UTC');
        $authTime = $authTimeUnix > 0
            ? (new \DateTimeImmutable('@' . $authTimeUnix))->setTimezone($utc)
            : null;
        $expUnix = (int) $claims['exp'];
        $expiresAt = (new \DateTimeImmutable('@' . $expUnix))->setTimezone($utc);

        return new ApplicationPrincipal(
            subject: (string) $claims['sub'],
            environmentId: (string) $ext['environment_id'],
            organisationId: (string) $ext['organisation_id'],
            role: $role,
            roles: $roles,
            permissions: $permissions,
            acr: $acr,
            authTime: $authTime,
            amr: $amr,
            groups: self::stringList($ext['groups'] ?? null),
            expiresAt: $expiresAt,
        );
    }

    private function resolveKey(string $keyId): string
    {
        $now = ($this->clock)();
        $known = $this->keys !== null && isset($this->keys[$keyId]);
        $stale = $this->keys === null || ($now - $this->loadedAt) >= $this->keyRefreshIntervalSeconds;
        $canRefetch = $this->attemptedAt === null || ($now - $this->attemptedAt) >= self::MIN_KEYS_REFETCH_SECONDS;

        if (($stale || !$known) && $canRefetch) {
            $this->attemptedAt = $now;
            try {
                $fetched = $this->fetchKeys();
                $this->keys = $fetched;
                $this->loadedAt = $now;
                $this->fetchError = null;
            } catch (ApplicationTokenKeysUnavailableException $error) {
                $this->fetchError = $error;
            }
            $known = $this->keys !== null && isset($this->keys[$keyId]);
        }

        if ($known && $this->keys !== null) {
            return $this->keys[$keyId];
        }
        if ($this->fetchError !== null) {
            throw $this->fetchError;
        }

        throw new ApplicationTokenRefusedException('custd: application token refused: token signing key is not published');
    }

    /**
     * @return array<string, string>
     */
    private function fetchKeys(): array
    {
        $response = $this->httpGetJwks();
        $status = $response['status'];
        $body = $response['body'];
        if ($status !== 200) {
            throw new ApplicationTokenKeysUnavailableException(
                "custd: application token signing keys unavailable: JWKS answered HTTP {$status}"
            );
        }
        if (strlen($body) > self::JWKS_MAX_BYTES) {
            throw new ApplicationTokenKeysUnavailableException(
                'custd: application token signing keys unavailable: JWKS payload too large'
            );
        }
        $decoded = json_decode($body, true);
        if (!is_array($decoded) || !is_array($decoded['keys'] ?? null)) {
            throw new ApplicationTokenKeysUnavailableException(
                'custd: application token signing keys unavailable: decode JWKS failed'
            );
        }

        $keys = [];
        foreach ($decoded['keys'] as $jwk) {
            if (!is_array($jwk)) {
                continue;
            }
            $parsed = self::rsaJwkToPem($jwk);
            if ($parsed !== null) {
                $keys[$parsed[0]] = $parsed[1];
            }
        }
        if ($keys === []) {
            throw new ApplicationTokenKeysUnavailableException(
                'custd: application token signing keys unavailable: JWKS has no RSA signing keys'
            );
        }

        return $keys;
    }

    /**
     * @return array{status:int, body:string}
     */
    private function httpGetJwks(): array
    {
        if (is_callable($this->jwksHttpClient)) {
            try {
                $result = ($this->jwksHttpClient)($this->jwksUrl);
            } catch (\Throwable $error) {
                throw new ApplicationTokenKeysUnavailableException(
                    'custd: application token signing keys unavailable: ' . $error->getMessage(),
                    0,
                    $error,
                );
            }
            if (!is_array($result) || !is_int($result['status'] ?? null) || !is_string($result['body'] ?? null)) {
                throw new ApplicationTokenKeysUnavailableException(
                    'custd: application token signing keys unavailable: invalid JWKS HTTP client response'
                );
            }

            return ['status' => $result['status'], 'body' => $result['body']];
        }

        $ch = curl_init($this->jwksUrl);
        curl_setopt_array($ch, [
            CURLOPT_HTTPGET => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
            CURLOPT_TIMEOUT => self::KEYS_FETCH_TIMEOUT_SECONDS,
        ]);
        $body = curl_exec($ch);
        if ($body === false) {
            throw new ApplicationTokenKeysUnavailableException(
                'custd: application token signing keys unavailable: ' . curl_error($ch)
            );
        }

        return [
            'status' => (int) curl_getinfo($ch, CURLINFO_HTTP_CODE),
            'body' => is_string($body) ? $body : '',
        ];
    }

    /**
     * Convert one RSA signing JWK into `[kid, PEM SubjectPublicKeyInfo]`, or null if not an RSA signing key.
     *
     * @param array<string, mixed> $jwk
     * @return array{0:string, 1:string}|null
     */
    private static function rsaJwkToPem(array $jwk): ?array
    {
        $kty = $jwk['kty'] ?? null;
        $kid = $jwk['kid'] ?? null;
        $use = $jwk['use'] ?? '';
        $nRaw = $jwk['n'] ?? null;
        $eRaw = $jwk['e'] ?? null;
        if ($kty !== 'RSA' || !is_string($kid) || $kid === '') {
            return null;
        }
        if (!is_string($use) || ($use !== '' && $use !== 'sig')) {
            return null;
        }
        if (!is_string($nRaw) || !is_string($eRaw)) {
            return null;
        }
        $modulus = self::base64UrlDecode($nRaw);
        $exponent = self::base64UrlDecode($eRaw);
        if (
            $modulus === null || $exponent === null
            || strlen($modulus) < 256 || strlen($exponent) === 0 || strlen($exponent) > 4
        ) {
            return null;
        }

        // Build DER RSAPublicKey ::= SEQUENCE { modulus INTEGER, publicExponent INTEGER }
        $rsaPublicKey = self::derSequence(self::derInteger($modulus) . self::derInteger($exponent));
        // AlgorithmIdentifier for rsaEncryption (OID 1.2.840.113549.1.1.1) + NULL parameters
        $algId = "\x30\x0d\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01\x05\x00";
        // BIT STRING with 0 unused bits prefix
        $bitString = "\x03" . self::derLength(strlen($rsaPublicKey) + 1) . "\x00" . $rsaPublicKey;
        $spki = self::derSequence($algId . $bitString);

        $pem = "-----BEGIN PUBLIC KEY-----\n"
            . chunk_split(base64_encode($spki), 64, "\n")
            . "-----END PUBLIC KEY-----\n";

        return [$kid, $pem];
    }

    private static function derSequence(string $content): string
    {
        return "\x30" . self::derLength(strlen($content)) . $content;
    }

    private static function derInteger(string $unsignedBigEndian): string
    {
        $trimmed = ltrim($unsignedBigEndian, "\x00");
        if ($trimmed === '') {
            $trimmed = "\x00";
        } elseif ((ord($trimmed[0]) & 0x80) !== 0) {
            $trimmed = "\x00" . $trimmed;
        }

        return "\x02" . self::derLength(strlen($trimmed)) . $trimmed;
    }

    private static function derLength(int $length): string
    {
        if ($length < 128) {
            return chr($length);
        }
        $bytes = '';
        $n = $length;
        while ($n > 0) {
            $bytes = chr($n & 0xff) . $bytes;
            $n >>= 8;
        }

        return chr(0x80 | strlen($bytes)) . $bytes;
    }

    private static function base64UrlDecode(string $segment): ?string
    {
        if ($segment === '' || strlen($segment) % 4 === 1 || preg_match('/^[A-Za-z0-9_-]+\z/', $segment) !== 1) {
            return null;
        }
        $padded = strtr($segment, '-_', '+/') . str_repeat('=', (4 - (strlen($segment) % 4)) % 4);
        $raw = base64_decode($padded, true);
        if ($raw === false) {
            return null;
        }
        $reencoded = rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
        if ($reencoded !== $segment) {
            return null;
        }

        return $raw;
    }

    /**
     * @return list<string>|null
     */
    private static function parseAudiences(mixed $value): ?array
    {
        if (is_string($value)) {
            return [$value];
        }
        if (!is_array($value) || !array_is_list($value)) {
            return null;
        }
        $result = [];
        foreach ($value as $item) {
            if (!is_string($item)) {
                return null;
            }
            $result[] = $item;
        }

        return $result;
    }

    private static function optionalInt(mixed $value): ?int
    {
        if ($value === null) {
            return 0;
        }

        return is_int($value) ? $value : null;
    }

    /**
     * @return list<string>
     */
    private static function stringList(mixed $value): array
    {
        if (!is_array($value)) {
            return [];
        }
        $out = [];
        foreach ($value as $item) {
            if (is_string($item)) {
                $out[] = $item;
            }
        }

        return $out;
    }

    private static function isSecureOrLocalHttp(string $url): bool
    {
        $parts = parse_url($url);
        $scheme = $parts['scheme'] ?? '';
        $host = $parts['host'] ?? '';
        if ($scheme === 'https') {
            return true;
        }

        return $scheme === 'http' && in_array($host, ['localhost', '127.0.0.1', '::1', 'host.docker.internal'], true);
    }
}
