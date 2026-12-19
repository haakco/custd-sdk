<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Account and acting user extracted from a verified Custd sign-in JWT. */
final readonly class SupportActor
{
    public function __construct(
        public AccountRef $account,
        public ActorUser $user,
    ) {
    }

    /**
     * Decodes a verified Custd sign-in JWT into a Support account and acting user, refusing any
     * token whose environment claim is missing or does not match $expectedEnvironmentUuid.
     */
    public static function fromSignInToken(string $token, string $expectedEnvironmentUuid): self
    {
        $expectedEnv = trim($expectedEnvironmentUuid);
        if ($expectedEnv === '') {
            throw new \InvalidArgumentException('custd support: expectedEnvironmentUuid is required');
        }
        $claims = self::decodeJwtPayload($token);
        $tokenEnv = self::firstStringClaim($claims, ['env_id', 'environment_id', 'environmentId']);
        if ($tokenEnv === null) {
            throw new \InvalidArgumentException('custd support: sign-in token is missing environment claim');
        }
        if (strtolower($tokenEnv) !== strtolower($expectedEnv)) {
            throw new \InvalidArgumentException(
                "custd support: sign-in token environment \"{$tokenEnv}\" does not match expected environment \"{$expectedEnv}\"",
            );
        }
        $accountId = self::firstStringClaim($claims, [
            'org_id',
            'organisation_id',
            'organization_id',
            'orgId',
            'organisationId',
        ]);
        if ($accountId === null) {
            throw new \InvalidArgumentException('custd support: sign-in token is missing organisation/account claim');
        }
        $userId = self::firstStringClaim($claims, ['user_id', 'sub', 'userId']);
        if ($userId === null) {
            throw new \InvalidArgumentException('custd support: sign-in token is missing user claim');
        }

        return new self(
            new AccountRef(
                $accountId,
                self::firstStringClaim($claims, [
                    'org_name',
                    'organisation_name',
                    'organization_name',
                    'orgName',
                    'organisationName',
                ]),
            ),
            new ActorUser(
                $userId,
                self::firstStringClaim($claims, ['name', 'display_name', 'preferred_username']),
                self::firstStringClaim($claims, ['email']),
                self::firstBoolClaim($claims, ['email_verified', 'emailVerified']),
            ),
        );
    }

    /** @return array<string, mixed> */
    private static function decodeJwtPayload(string $raw): array
    {
        $trimmed = trim($raw);
        if (stripos($trimmed, 'Bearer ') === 0) {
            $trimmed = trim(substr($trimmed, 7));
        }
        $parts = explode('.', $trimmed);
        if (count($parts) !== 3 || $parts[0] === '' || $parts[1] === '' || $parts[2] === '') {
            throw new \InvalidArgumentException('custd support: sign-in token must be a compact JWT');
        }
        $b64 = strtr($parts[1], '-_', '+/');
        $pad = strlen($b64) % 4;
        if ($pad > 0) {
            $b64 .= str_repeat('=', 4 - $pad);
        }
        $decoded = base64_decode($b64, true);
        if ($decoded === false) {
            throw new \InvalidArgumentException('custd support: invalid sign-in token payload encoding');
        }
        $claims = json_decode($decoded, true);
        if (!is_array($claims)) {
            throw new \InvalidArgumentException('custd support: sign-in token payload must be a JSON object');
        }

        return $claims;
    }

    /**
     * @param array<string, mixed> $claims
     * @param list<string> $keys
     */
    private static function firstStringClaim(array $claims, array $keys): ?string
    {
        foreach ($keys as $key) {
            if (isset($claims[$key]) && is_string($claims[$key])) {
                $trimmed = trim($claims[$key]);
                if ($trimmed !== '') {
                    return $trimmed;
                }
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed> $claims
     * @param list<string> $keys
     */
    private static function firstBoolClaim(array $claims, array $keys): bool
    {
        foreach ($keys as $key) {
            if (isset($claims[$key]) && is_bool($claims[$key])) {
                return $claims[$key];
            }
        }

        return false;
    }
}
