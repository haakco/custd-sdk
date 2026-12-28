<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

use HaakCo\Custd\Problem;

/**
 * In-memory Steps 2–6 route handlers for FakeCustd.
 *
 * @internal
 */
final class FakeSteps2To6Router
{
    private int $seq = 0;

    /** @var array<string, array<string, array<string, mixed>>> */
    private array $membersByOrg = [];

    /** @var array<string, array<string, array<string, mixed>>> */
    private array $invitesByOrg = [];

    /** @var array<string, array<string, array{summary: array<string, mixed>, rawKey: string, revoked: bool}>> */
    private array $apiKeysByOrg = [];

    /** @var array<string, array{orgId: string, keyId: string}> */
    private array $apiKeyByRaw = [];

    /** @var array<string, array<string, mixed>> */
    private array $plans = [];

    /** @var array<string, array<string, mixed>> */
    private array $orgPlans = [];

    /** @var array<string, array<string, mixed>> */
    private array $flags = [];

    /** @var array<string, list<array<string, mixed>>> */
    private array $inboxBySub = [];

    /** @var array<string, array<string, mixed>> */
    private array $prefsBySub = [];

    /** @var array<string, array<string, array{webhook: array<string, mixed>, signingSecret: string}>> */
    private array $webhooksByOrg = [];

    /** @var array<string, array<string, mixed>> */
    private array $deliveriesById = [];

    /** @var array<string, array<string, mixed>> */
    private array $jobs = [];

    private string $jobSigningSecret = 'jobsec_fake';

    private ?string $previousJobSigningSecret = null;

    private int $previousJobSigningSecretExpiresAt = 0;

    /** @var array<string, array<string, array<string, mixed>>> */
    private array $searchDocsByOrg = [];

    /** @var array<string, array<string, array<string, mixed>>> */
    private array $importsByOrg = [];

    /** @var list<array<string, mixed>> */
    private array $pdfTemplates = [];

    /** @param \Closure(): int $clock The current Unix time. */
    public function __construct(private readonly \Closure $clock)
    {
    }

    /** @param array<string, mixed> $member */
    public function addOrgMember(string $orgId, array $member): void
    {
        $id = is_string($member['membershipId'] ?? null) ? $member['membershipId'] : $this->nextId('mem');
        $role = is_string($member['role'] ?? null) ? $member['role'] : 'member';
        $member['membershipId'] = $id;
        $member['role'] = $role;
        $member['roles'] = is_array($member['roles'] ?? null) ? $member['roles'] : [$role];
        $member['permissions'] = is_array($member['permissions'] ?? null) ? $member['permissions'] : [];
        $member['emailVerified'] = ($member['emailVerified'] ?? false) === true;
        $member['joinedAt'] = is_string($member['joinedAt'] ?? null) ? $member['joinedAt'] : $this->isoTime();
        $this->membersByOrg[$orgId][$id] = $member;
    }

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed>|string|null $body
     * @param list<array<string, mixed>> $auditEvents
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    public function handle(
        string $method,
        string $path,
        array $query,
        array|string|null $body,
        array $auditEvents,
    ): ?array {
        $payload = self::decodeBody($body);

        return $this->handleAdmin($method, $path, $query, $payload, $auditEvents)
            ?? $this->handleNotifications($method, $path, $query, $payload)
            ?? $this->handleProcessing($method, $path, $query, $payload);
    }

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed> $payload
     * @param list<array<string, mixed>> $auditEvents
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleAdmin(
        string $method,
        string $path,
        array $query,
        array $payload,
        array $auditEvents,
    ): ?array {
        $now = $this->isoTime();

        if ($method === 'POST' && preg_match('#^/api/v1/admin/environments/([^/]+)/api-keys/verify$#', $path) === 1) {
            $raw = is_string($payload['key'] ?? null) ? $payload['key'] : '';
            $loc = $this->apiKeyByRaw[$raw] ?? null;
            if ($loc === null) {
                return self::json(200, ['valid' => false, 'reason' => 'not_found']);
            }
            $entry = $this->apiKeysByOrg[$loc['orgId']][$loc['keyId']] ?? null;
            if ($entry === null || $entry['revoked']) {
                return self::json(200, ['valid' => false, 'reason' => 'revoked']);
            }
            $s = $entry['summary'];

            return self::json(200, [
                'valid' => true,
                'reason' => 'ok',
                'keyId' => $s['id'],
                'environmentId' => $s['environmentId'],
                'organisationId' => $s['organisationId'],
                'name' => $s['name'],
                'scopes' => $s['scopes'],
            ]);
        }

        if ($method === 'GET' && preg_match('#^/api/v1/admin/environments/([^/]+)/plans$#', $path, $m) === 1) {
            return self::json(200, ['environmentId' => rawurldecode($m[1]), 'plans' => array_values($this->plans)]);
        }
        if (preg_match('#^/api/v1/admin/environments/([^/]+)/plans/([^/]+)$#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $planKey = rawurldecode($m[2]);
            if ($method === 'PUT') {
                $plan = [
                    'id' => $this->nextId('01950000-0000-7000-8700'),
                    'environmentId' => $envId,
                    'planKey' => $planKey,
                    'name' => is_string($payload['name'] ?? null) ? $payload['name'] : $planKey,
                    'features' => is_array($payload['features'] ?? null) ? array_values($payload['features']) : [],
                    'limits' => is_array($payload['limits'] ?? null) && $payload['limits'] !== [] ? $payload['limits'] : (object) [],
                    'trialDays' => is_int($payload['trialDays'] ?? null) ? $payload['trialDays'] : 0,
                    'monthlyPriceCents' => is_int($payload['monthlyPriceCents'] ?? null) ? $payload['monthlyPriceCents'] : 0,
                    'currency' => is_string($payload['currency'] ?? null) ? $payload['currency'] : 'USD',
                    'gracePeriodDays' => is_int($payload['gracePeriodDays'] ?? null) ? $payload['gracePeriodDays'] : 7,
                    'failedPaymentAction' => is_string($payload['failedPaymentAction'] ?? null) ? $payload['failedPaymentAction'] : 'read_only',
                    'createdAt' => $now,
                    'updatedAt' => $now,
                ];
                $this->plans[$planKey] = $plan;

                return self::json(200, $plan);
            }
            if ($method === 'DELETE') {
                if (in_array($planKey, array_column($this->orgPlans, 'planKey'), true)) {
                    return self::problem(409, 'plan_in_use', 'an organisation is on this plan');
                }
                unset($this->plans[$planKey]);

                return self::noContent();
            }
        }

        if ($method === 'GET' && preg_match('#^/api/v1/admin/environments/([^/]+)/feature-flags$#', $path, $m) === 1) {
            return self::json(200, ['environmentId' => rawurldecode($m[1]), 'flags' => array_values($this->flags)]);
        }
        if (preg_match('#^/api/v1/admin/environments/([^/]+)/feature-flags/([^/]+)$#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $flagKey = rawurldecode($m[2]);
            if ($method === 'PUT') {
                $overrides = is_array($payload['orgOverrides'] ?? null) ? $payload['orgOverrides'] : [];
                $fl = [
                    'id' => $this->nextId('01950000-0000-7000-8800'),
                    'environmentId' => $envId,
                    'flagKey' => $flagKey,
                    'description' => is_string($payload['description'] ?? null) ? $payload['description'] : '',
                    'defaultEnabled' => (bool) ($payload['defaultEnabled'] ?? false),
                    'orgOverrides' => $overrides === [] ? (object) [] : $overrides,
                    'rolloutPercent' => is_int($payload['rolloutPercent'] ?? null) ? $payload['rolloutPercent'] : 0,
                    'createdAt' => $now,
                    'updatedAt' => $now,
                ];
                $this->flags[$flagKey] = $fl;

                return self::json(200, $fl);
            }
            if ($method === 'DELETE') {
                unset($this->flags[$flagKey]);

                return self::noContent();
            }
        }

        if ($method === 'GET' && preg_match('#^/api/v1/admin/environments/([^/]+)/principals/([^/]+)/organisations$#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $sub = rawurldecode($m[2]);
            $orgs = [];
            foreach ($this->membersByOrg as $oid => $members) {
                foreach ($members as $mem) {
                    if (($mem['subject'] ?? null) === $sub) {
                        $orgs[] = [
                            'organisationId' => $oid,
                            'slug' => $oid,
                            'name' => $oid,
                            'role' => $mem['role'],
                            'roles' => $mem['roles'],
                            'permissions' => $mem['permissions'],
                        ];
                    }
                }
            }

            return self::json(200, ['environmentId' => $envId, 'subject' => $sub, 'organisations' => $orgs]);
        }

        if (preg_match('#^/api/v1/admin/environments/([^/]+)/organisations/([^/]+)/(.*)$#', $path, $m) === 1) {
            return $this->handleAdminOrg($method, rawurldecode($m[1]), rawurldecode($m[2]), $m[3], $query, $payload, $auditEvents, $now);
        }

        return null;
    }

    /**
     * Why Custd would refuse who is acting, or null. A server must name the person acting on members,
     * invitations and keys. Team writes require an active organisation member who can manage the team
     * without outranking their own built-in role. A key cannot do more than a seeded member holds.
     *
     * @param array<string, mixed> $query
     * @param array<string, mixed> $payload
     */
    private function refusedActor(string $method, string $orgId, string $rest, array $query, array $payload): ?string
    {
        $area = explode('/', $rest)[0];
        if ($method === 'GET' || !in_array($area, ['members', 'invitations', 'api-keys'], true)) {
            return null;
        }
        $rawSubject = $payload['actorSubject'] ?? $query['actorSubject'] ?? null;
        if (!is_string($rawSubject) || trim($rawSubject) === '') {
            return 'actorSubject is required';
        }
        $subject = trim($rawSubject);
        if ($area === 'api-keys') {
            return $this->refusedApiKeyActor($orgId, $subject, $payload);
        }

        return $this->refusedTeamActor($method, $orgId, $rest, $subject, $payload);
    }

    /** @param array<string, mixed> $payload */
    private function refusedApiKeyActor(string $orgId, string $subject, array $payload): ?string
    {
        $scopes = is_array($payload['scopes'] ?? null) ? $payload['scopes'] : [];
        $member = $this->findMemberBySubject($orgId, $subject);
        if ($member === null) {
            return null;
        }
        $held = self::extractPermissions($member);
        if (!in_array('*', $held, true) && array_diff($scopes, $held) !== []) {
            return 'a key cannot do more than the person creating it';
        }

        return null;
    }

    /** @param array<string, mixed> $payload */
    private function refusedTeamActor(string $method, string $orgId, string $rest, string $subject, array $payload): ?string
    {
        $actor = $this->findMemberBySubject($orgId, $subject);
        if ($actor === null) {
            return 'actor is not an active member of the organisation';
        }
        if (!self::canManageTeam($actor)) {
            return 'actor is not permitted to manage organisation members';
        }
        if (self::isAdministrator($actor)) {
            return null;
        }

        $actorRank = self::highestBuiltInRoleRank(self::extractRoles($actor));

        if ($rest === 'invitations' && $method === 'POST') {
            return self::refusedRequestedRoles($payload, $actorRank, 'cannot invite a role that outranks the actor');
        }
        if ($method === 'DELETE' && preg_match('#^invitations/([^/]+)$#', $rest, $m) === 1) {
            $inv = $this->invitesByOrg[$orgId][rawurldecode($m[1])] ?? null;

            return is_array($inv) && self::rolesExceedRank(self::extractRoles($inv), $actorRank)
                ? 'cannot revoke an invitation that outranks the actor'
                : null;
        }
        if ($method === 'PUT' && preg_match('#^members/([^/]+)/roles$#', $rest, $m) === 1) {
            $target = $this->membersByOrg[$orgId][rawurldecode($m[1])] ?? null;
            if (is_array($target) && self::rolesExceedRank(self::extractRoles($target), $actorRank)) {
                return 'cannot modify a member that outranks the actor';
            }

            return self::refusedRequestedRoles($payload, $actorRank, 'cannot grant a role that outranks the actor');
        }
        if ($method === 'DELETE' && preg_match('#^members/([^/]+)$#', $rest, $m) === 1) {
            $target = $this->membersByOrg[$orgId][rawurldecode($m[1])] ?? null;

            return is_array($target) && self::rolesExceedRank(self::extractRoles($target), $actorRank)
                ? 'cannot remove a member that outranks the actor'
                : null;
        }

        return null;
    }

    /** @param array<string, mixed> $payload */
    private static function refusedRequestedRoles(array $payload, int $actorRank, string $message): ?string
    {
        $requested = self::extractRoles($payload);
        if ($requested === []) {
            $requested = ['member'];
        }

        return self::rolesExceedRank($requested, $actorRank) ? $message : null;
    }

    /** @return array<string, mixed>|null */
    private function findMemberBySubject(string $orgId, string $subject): ?array
    {
        foreach ($this->membersByOrg[$orgId] ?? [] as $member) {
            if (is_string($member['subject'] ?? null) && trim($member['subject']) === $subject) {
                return $member;
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed> $record
     * @return list<string>
     */
    private static function extractRoles(array $record): array
    {
        $out = [];
        if (is_string($record['role'] ?? null)) {
            $role = strtolower(trim($record['role']));
            if ($role !== '') {
                $out[] = $role;
            }
        }
        if (is_array($record['roles'] ?? null)) {
            foreach ($record['roles'] as $item) {
                if (!is_string($item)) {
                    continue;
                }
                $role = strtolower(trim($item));
                if ($role !== '' && !in_array($role, $out, true)) {
                    $out[] = $role;
                }
            }
        }

        return $out;
    }

    /**
     * @param array<string, mixed> $member
     * @return list<string>
     */
    private static function extractPermissions(array $member): array
    {
        if (!is_array($member['permissions'] ?? null)) {
            return [];
        }
        $out = [];
        foreach ($member['permissions'] as $item) {
            if (!is_string($item)) {
                continue;
            }
            $perm = trim($item);
            if ($perm !== '' && !in_array($perm, $out, true)) {
                $out[] = $perm;
            }
        }

        return $out;
    }

    /** @param array<string, mixed> $member */
    private static function isAdministrator(array $member): bool
    {
        return in_array('administrator', self::extractRoles($member), true);
    }

    /** @param array<string, mixed> $member */
    private static function canManageTeam(array $member): bool
    {
        if (self::isAdministrator($member)) {
            return true;
        }
        $permissions = self::extractPermissions($member);

        return in_array('team.manage', $permissions, true) || in_array('*', $permissions, true);
    }

    private static function builtInRoleRank(string $role): int
    {
        return match (strtolower(trim($role))) {
            'viewer' => 1,
            'member' => 2,
            'administrator' => 3,
            default => 0,
        };
    }

    /** @param list<string> $roles */
    private static function highestBuiltInRoleRank(array $roles): int
    {
        $best = 0;
        foreach ($roles as $role) {
            $rank = self::builtInRoleRank($role);
            if ($rank > $best) {
                $best = $rank;
            }
        }

        return $best;
    }

    /** @param list<string> $roles */
    private static function rolesExceedRank(array $roles, int $actorRank): bool
    {
        foreach ($roles as $role) {
            $rank = self::builtInRoleRank($role);
            if ($rank > 0 && $rank > $actorRank) {
                return true;
            }
        }

        return false;
    }

    /** @return array{status:int, body:string, headers:array<string, string>} */
    private static function problem(int $status, string $code, string $detail): array
    {
        return self::json($status, ['status' => $status, 'code' => $code, 'detail' => $detail]);
    }

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed> $payload
     * @param list<array<string, mixed>> $auditEvents
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleAdminOrg(
        string $method,
        string $envId,
        string $orgId,
        string $rest,
        array $query,
        array $payload,
        array $auditEvents,
        string $now,
    ): ?array {
        $refusal = $this->refusedActor($method, $orgId, $rest, $query, $payload);
        if ($refusal !== null) {
            return self::problem(403, 'privilege_escalation_refused', $refusal);
        }
        if ($rest === 'members' && $method === 'GET') {
            return self::json(200, [
                'environmentId' => $envId,
                'organisationId' => $orgId,
                'members' => array_values($this->membersByOrg[$orgId] ?? []),
                'invitations' => array_values($this->invitesByOrg[$orgId] ?? []),
            ]);
        }
        if ($method === 'DELETE' && preg_match('#^members/([^/]+)$#', $rest, $m) === 1) {
            unset($this->membersByOrg[$orgId][rawurldecode($m[1])]);

            return self::noContent();
        }
        if ($method === 'PUT' && preg_match('#^members/([^/]+)/roles$#', $rest, $m) === 1) {
            $memId = rawurldecode($m[1]);
            $roles = is_array($payload['roles'] ?? null) ? array_values($payload['roles']) : (is_string($payload['role'] ?? null) ? [$payload['role']] : []);
            $role = is_string($payload['role'] ?? null) ? $payload['role'] : (is_string($roles[0] ?? null) ? $roles[0] : 'member');
            if (isset($this->membersByOrg[$orgId][$memId])) {
                $this->membersByOrg[$orgId][$memId]['role'] = $role;
                $this->membersByOrg[$orgId][$memId]['roles'] = $roles;
            }

            return self::json(200, ['membershipId' => $memId, 'organisationId' => $orgId, 'role' => $role, 'roles' => $roles, 'permissions' => []]);
        }
        if ($rest === 'invitations' && $method === 'POST') {
            $invId = $this->nextId('01950000-0000-7000-8500');
            $exp = $this->isoTime(72 * 3600);
            $roles = is_array($payload['roles'] ?? null) ? array_values($payload['roles']) : [];
            $role = is_string($payload['role'] ?? null) ? $payload['role'] : (is_string($roles[0] ?? null) ? $roles[0] : 'member');
            if ($roles === []) {
                $roles = [$role];
            }
            $inv = [
                'invitationId' => $invId,
                'email' => is_string($payload['email'] ?? null) ? $payload['email'] : '',
                'role' => $role,
                'roles' => $roles,
                'state' => 'pending',
                'expiresAt' => $exp,
                'createdAt' => $now,
            ];
            $this->invitesByOrg[$orgId][$invId] = $inv;

            return self::json(201, ['invitation' => $inv, 'inviteToken' => 'fake-invite-token-' . $invId, 'expiresAt' => $exp]);
        }
        if ($method === 'DELETE' && preg_match('#^invitations/([^/]+)$#', $rest, $m) === 1) {
            unset($this->invitesByOrg[$orgId][rawurldecode($m[1])]);

            return self::noContent();
        }
        if ($rest === 'api-keys' && $method === 'POST') {
            $kid = $this->nextId('01950000-0000-7000-8600');
            $raw = sprintf('ck_test_%016d', $this->seq);
            $summary = [
                'id' => $kid,
                'environmentId' => $envId,
                'organisationId' => $orgId,
                'name' => is_string($payload['name'] ?? null) ? $payload['name'] : '',
                'keyPrefix' => substr($raw, 0, 12),
                'scopes' => is_array($payload['scopes'] ?? null) ? array_values($payload['scopes']) : [],
                'createdBy' => is_string($payload['actorSubject'] ?? null) ? $payload['actorSubject'] : '',
                'createdAt' => $now,
            ];
            $this->apiKeysByOrg[$orgId][$kid] = ['summary' => $summary, 'rawKey' => $raw, 'revoked' => false];
            $this->apiKeyByRaw[$raw] = ['orgId' => $orgId, 'keyId' => $kid];

            return self::json(201, ['key' => $summary, 'rawKey' => $raw]);
        }
        if ($rest === 'api-keys' && $method === 'GET') {
            $keys = array_map(static fn (array $e): array => $e['summary'], array_values($this->apiKeysByOrg[$orgId] ?? []));

            return self::json(200, ['environmentId' => $envId, 'organisationId' => $orgId, 'keys' => $keys]);
        }
        if ($method === 'DELETE' && preg_match('#^api-keys/([^/]+)$#', $rest, $m) === 1) {
            $kid = rawurldecode($m[1]);
            if (isset($this->apiKeysByOrg[$orgId][$kid])) {
                $this->apiKeysByOrg[$orgId][$kid]['revoked'] = true;
                $this->apiKeysByOrg[$orgId][$kid]['summary']['revokedAt'] = $now;
            }

            return self::noContent();
        }
        if ($rest === 'audit-events' && $method === 'GET') {
            $actionFilter = is_string($query['action'] ?? null) ? $query['action'] : '';
            $events = [];
            foreach ($auditEvents as $ev) {
                $act = is_string($ev['action'] ?? null) ? $ev['action'] : '';
                if ($actionFilter !== '' && $act !== $actionFilter) {
                    continue;
                }
                $events[] = [
                    'eventId' => is_string($ev['eventId'] ?? null) ? $ev['eventId'] : '',
                    'action' => $act,
                    'resourceType' => is_string($ev['resourceType'] ?? null) ? $ev['resourceType'] : '',
                    'outcome' => is_string($ev['outcome'] ?? null) ? $ev['outcome'] : 'success',
                    'createdAt' => $now,
                ];
            }

            return self::json(200, ['environmentId' => $envId, 'organisationId' => $orgId, 'events' => $events]);
        }
        if ($rest === 'plan' && $method === 'GET') {
            $sub = $this->orgPlans[$orgId] ?? [
                'id' => $this->nextId('01950000-0000-7000-8750'),
                'environmentId' => $envId,
                'organisationId' => $orgId,
                'planKey' => 'free',
                'status' => 'active',
                'createdAt' => $now,
                'updatedAt' => $now,
            ];
            $planKey = is_string($sub['planKey'] ?? null) ? $sub['planKey'] : 'free';
            $out = ['subscription' => $sub];
            if (isset($this->plans[$planKey])) {
                $out['plan'] = $this->plans[$planKey];
            }

            return self::json(200, $out);
        }
        if ($rest === 'plan' && $method === 'PUT') {
            $planKey = is_string($payload['planKey'] ?? null) ? $payload['planKey'] : 'free';
            $sub = [
                'id' => $this->nextId('01950000-0000-7000-8750'),
                'environmentId' => $envId,
                'organisationId' => $orgId,
                'planKey' => $planKey,
                'status' => is_string($payload['status'] ?? null) ? $payload['status'] : 'active',
                'createdAt' => $now,
                'updatedAt' => $now,
            ];
            $this->orgPlans[$orgId] = $sub;
            $out = ['subscription' => $sub];
            if (isset($this->plans[$planKey])) {
                $out['plan'] = $this->plans[$planKey];
            }

            return self::json(200, $out);
        }
        if ($rest === 'entitlements/check' && $method === 'POST') {
            $sub = $this->orgPlans[$orgId] ?? null;
            $planKey = is_array($sub) && is_string($sub['planKey'] ?? null) ? $sub['planKey'] : 'free';
            $status = is_array($sub) && is_string($sub['status'] ?? null) ? $sub['status'] : 'active';
            $plan = $this->plans[$planKey] ?? null;
            $allowed = true;
            $reason = 'allowed';
            $resp = ['allowed' => true, 'reason' => 'allowed', 'planKey' => $planKey, 'status' => $status, 'cacheTtlSeconds' => 60];
            $feature = is_string($payload['feature'] ?? null) ? $payload['feature'] : '';
            if ($feature !== '' && is_array($plan) && is_array($plan['features'] ?? null) && !in_array($feature, $plan['features'], true)) {
                $allowed = false;
                $reason = 'feature_not_in_plan';
            }
            $limitKey = is_string($payload['limitKey'] ?? null) ? $payload['limitKey'] : '';
            if ($limitKey !== '' && is_array($plan) && is_array($plan['limits'] ?? null) && isset($plan['limits'][$limitKey])) {
                $lim = (int) $plan['limits'][$limitKey];
                $usage = is_int($payload['currentUsage'] ?? null) ? $payload['currentUsage'] : 0;
                $resp['limit'] = $lim;
                $resp['remaining'] = max(0, $lim - $usage);
                if ($usage >= $lim) {
                    $allowed = false;
                    $reason = 'limit_exceeded';
                }
            }
            $resp['allowed'] = $allowed;
            $resp['reason'] = $reason;

            return self::json(200, $resp);
        }
        if ($rest === 'feature-flags' && $method === 'GET') {
            $evaluated = [];
            foreach ($this->flags as $fl) {
                $overrides = is_array($fl['orgOverrides'] ?? null) ? $fl['orgOverrides'] : [];
                $has = array_key_exists($orgId, $overrides);
                $evaluated[] = [
                    'flagKey' => $fl['flagKey'],
                    'enabled' => $has ? (bool) $overrides[$orgId] : (bool) $fl['defaultEnabled'],
                    'source' => $has ? 'org_override' : 'default',
                    'description' => $fl['description'],
                ];
            }

            return self::json(200, ['environmentId' => $envId, 'organisationId' => $orgId, 'flags' => $evaluated]);
        }

        return null;
    }

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed> $payload
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleNotifications(string $method, string $path, array $query, array $payload): ?array
    {
        $now = $this->isoTime();

        if ($method === 'POST' && preg_match('#^/v1/notifications/environments/([^/]+)/notify$#', $path, $m) === 1) {
            return self::json(200, $this->routeNotify(rawurldecode($m[1]), $payload, $now));
        }
        if ($method === 'GET' && preg_match('#^/v1/notifications/environments/([^/]+)/inbox/([^/]+)$#', $path, $m) === 1) {
            $sub = rawurldecode($m[2]);
            $items = $this->inboxBySub[$sub] ?? [];
            $unread = count(array_filter($items, static fn (array $it): bool => !isset($it['readAt'])));
            if (($query['unreadOnly'] ?? null) === 'true') {
                $items = array_values(array_filter($items, static fn (array $it): bool => !isset($it['readAt'])));
            }

            return self::json(200, ['items' => $items, 'unreadCount' => $unread]);
        }
        if ($method === 'POST' && preg_match('#^/v1/notifications/environments/([^/]+)/inbox/([^/]+)/read-all$#', $path, $m) === 1) {
            $sub = rawurldecode($m[2]);
            $count = 0;
            foreach ($this->inboxBySub[$sub] ?? [] as $idx => $it) {
                if (!isset($it['readAt'])) {
                    $this->inboxBySub[$sub][$idx]['readAt'] = $now;
                    $count++;
                }
            }

            return self::json(200, ['updatedCount' => $count, 'readAt' => $now]);
        }
        if ($method === 'POST' && preg_match('#^/v1/notifications/environments/([^/]+)/inbox/([^/]+)/([^/]+)/read$#', $path, $m) === 1) {
            $sub = rawurldecode($m[2]);
            $nid = rawurldecode($m[3]);
            foreach ($this->inboxBySub[$sub] ?? [] as $idx => $it) {
                if (($it['id'] ?? null) === $nid) {
                    $this->inboxBySub[$sub][$idx]['readAt'] = $now;
                }
            }

            return self::json(200, ['notificationId' => $nid, 'readAt' => $now]);
        }
        if (preg_match('#^/v1/notifications/environments/([^/]+)/preferences/([^/]+)$#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            $sub = rawurldecode($m[2]);
            if ($method === 'GET') {
                return self::json(200, $this->prefsBySub[$sub] ?? [
                    'environmentId' => $envId,
                    'recipientSubject' => $sub,
                    'quietHoursEnabled' => false,
                    'timezone' => 'UTC',
                    'locale' => 'en',
                    'channelPrefs' => (object) [],
                    'updatedAt' => $now,
                ]);
            }
            if ($method === 'PUT') {
                $ch = is_array($payload['channelPrefs'] ?? null) ? $payload['channelPrefs'] : [];
                $prefs = [
                    'environmentId' => $envId,
                    'recipientSubject' => $sub,
                    'quietHoursEnabled' => (bool) ($payload['quietHoursEnabled'] ?? false),
                    'timezone' => is_string($payload['timezone'] ?? null) ? $payload['timezone'] : 'UTC',
                    'locale' => is_string($payload['locale'] ?? null) ? $payload['locale'] : 'en',
                    'channelPrefs' => $ch === [] ? (object) [] : $ch,
                    'updatedAt' => $now,
                ];
                if (is_string($payload['quietHoursStart'] ?? null) && trim($payload['quietHoursStart']) !== '') {
                    $prefs['quietHoursStart'] = trim($payload['quietHoursStart']);
                }
                if (is_string($payload['quietHoursEnd'] ?? null) && trim($payload['quietHoursEnd']) !== '') {
                    $prefs['quietHoursEnd'] = trim($payload['quietHoursEnd']);
                }
                $this->prefsBySub[$sub] = $prefs;

                return self::json(200, $prefs);
            }
        }
        if (preg_match('#^/v1/notifications/environments/([^/]+)/jobs$#', $path, $m) === 1) {
            $envId = rawurldecode($m[1]);
            if ($method === 'POST') {
                return $this->enqueueJob($envId, $payload, $now);
            }
            if ($method === 'GET') {
                return self::json(200, ['jobs' => array_values($this->jobs)]);
            }
        }
        if ($method === 'GET' && preg_match('#^/v1/notifications/environments/[^/]+/jobs/signing-secret$#', $path) === 1) {
            return $this->jobSigningSecretResponse();
        }
        if ($method === 'POST' && preg_match('#^/v1/notifications/environments/[^/]+/jobs/signing-secret/rotate$#', $path) === 1) {
            return $this->rotateJobSigningSecret($payload);
        }
        if ($method === 'GET' && preg_match('#^/v1/notifications/environments/([^/]+)/jobs/([^/]+)$#', $path, $m) === 1) {
            $job = $this->jobs[rawurldecode($m[2])] ?? null;

            return $job !== null ? self::json(200, $job) : self::notFound('job not found');
        }
        if ($method === 'POST' && preg_match('#^/v1/notifications/environments/([^/]+)/jobs/([^/]+)/(cancel|retry)$#', $path, $m) === 1) {
            $jid = rawurldecode($m[2]);
            if (!isset($this->jobs[$jid])) {
                return self::notFound('job not found');
            }

            return $m[3] === 'cancel' ? $this->cancelJob($jid, $now) : $this->retryJob($jid, $now);
        }
        if (preg_match('#^/v1/notifications/environments/([^/]+)/organisations/([^/]+)/webhooks(?:/(.*))?$#', $path, $m) === 1) {
            return $this->handleWebhooks($method, rawurldecode($m[1]), rawurldecode($m[2]), $m[3] ?? '', $payload, $now);
        }

        return null;
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleWebhooks(string $method, string $envId, string $orgId, string $rest, array $payload, string $now): ?array
    {
        if ($rest === '' && $method === 'POST') {
            $wid = $this->nextId('01950000-0000-7000-8b00');
            $secret = sprintf('whsec_fake_%012d', $this->seq);
            $wh = [
                'id' => $wid,
                'environmentId' => $envId,
                'organisationId' => $orgId,
                'url' => is_string($payload['url'] ?? null) ? $payload['url'] : '',
                'events' => is_array($payload['events'] ?? null) ? array_values($payload['events']) : [],
                'enabled' => (bool) ($payload['enabled'] ?? true),
                'createdAt' => $now,
                'updatedAt' => $now,
            ];
            $this->webhooksByOrg[$orgId][$wid] = ['webhook' => $wh, 'signingSecret' => $secret];

            return self::json(201, [...$wh, 'signingSecret' => $secret]);
        }
        if ($rest === '' && $method === 'GET') {
            $list = array_map(static fn (array $e): array => $e['webhook'], array_values($this->webhooksByOrg[$orgId] ?? []));

            return self::json(200, ['webhooks' => $list]);
        }
        if ($rest === 'emit' && $method === 'POST') {
            if (self::hasNul($payload['eventId'] ?? null)) {
                return self::invalid('invalid customer webhook request: eventId must not contain a NUL character');
            }
            if (self::hasNul($payload['payload'] ?? null)) {
                return self::invalid('invalid customer webhook request: payload must not contain a NUL character');
            }
            $evId = is_string($payload['eventId'] ?? null) ? $payload['eventId'] : $this->nextId('01950000-0000-7000-8c00');
            $evType = is_string($payload['eventType'] ?? null) ? $payload['eventType'] : '';
            $dels = [];
            foreach ($this->webhooksByOrg[$orgId] ?? [] as $entry) {
                $wh = $entry['webhook'];
                $events = is_array($wh['events'] ?? null) ? $wh['events'] : [];
                if (!($wh['enabled'] ?? false) || (!in_array($evType, $events, true) && !in_array('*', $events, true))) {
                    continue;
                }
                $did = $this->nextId('01950000-0000-7000-8d00');
                $del = [
                    'id' => $did,
                    'environmentId' => $envId,
                    'organisationId' => $orgId,
                    'webhookId' => $wh['id'],
                    'eventType' => $evType,
                    'eventId' => $evId,
                    'status' => 'delivered',
                    'attempts' => 1,
                    'createdAt' => $now,
                ];
                $this->deliveriesById[$did] = $del;
                $dels[] = $del;
            }

            return self::json(202, ['eventId' => $evId, 'matchedCount' => count($dels), 'deliveries' => $dels]);
        }
        if ($method === 'POST' && preg_match('#^deliveries/([^/]+)/replay$#', $rest, $m) === 1) {
            $did = rawurldecode($m[1]);
            if (!isset($this->deliveriesById[$did])) {
                return self::notFound('delivery not found');
            }
            $this->deliveriesById[$did]['attempts'] = (int) $this->deliveriesById[$did]['attempts'] + 1;

            return self::json(200, $this->deliveriesById[$did]);
        }
        if ($method === 'GET' && preg_match('#^([^/]+)/deliveries$#', $rest, $m) === 1) {
            $wid = rawurldecode($m[1]);
            $list = array_values(array_filter($this->deliveriesById, static fn (array $d): bool => ($d['webhookId'] ?? null) === $wid));

            return self::json(200, ['deliveries' => $list]);
        }
        if (preg_match('#^([^/]+)$#', $rest, $m) === 1) {
            $wid = rawurldecode($m[1]);
            if ($method === 'PATCH') {
                if (!isset($this->webhooksByOrg[$orgId][$wid])) {
                    return self::notFound('webhook not found');
                }
                $wh = &$this->webhooksByOrg[$orgId][$wid]['webhook'];
                if (is_string($payload['url'] ?? null)) {
                    $wh['url'] = $payload['url'];
                }
                if (is_array($payload['events'] ?? null)) {
                    $wh['events'] = array_values($payload['events']);
                }
                if (is_bool($payload['enabled'] ?? null)) {
                    $wh['enabled'] = $payload['enabled'];
                }
                $wh['updatedAt'] = $now;
                $out = $wh;
                if (($payload['rotateSecret'] ?? false) === true) {
                    $out['signingSecret'] = 'whsec_rotated_' . ($this->seq + 1);
                    $this->webhooksByOrg[$orgId][$wid]['signingSecret'] = $out['signingSecret'];
                }

                return self::json(200, $out);
            }
            if ($method === 'DELETE') {
                unset($this->webhooksByOrg[$orgId][$wid]);

                return self::noContent();
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed> $payload
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleProcessing(string $method, string $path, array $query, array $payload): ?array
    {
        $now = $this->isoTime();

        if (preg_match('#^/api/v1/processing/environments/([^/]+)/pdf/templates$#', $path) === 1) {
            if ($method === 'POST') {
                $key = is_string($payload['templateKey'] ?? null) ? $payload['templateKey'] : '';
                $ver = 1;
                foreach ($this->pdfTemplates as $t) {
                    if (($t['templateKey'] ?? null) === $key && (int) $t['version'] >= $ver) {
                        $ver = (int) $t['version'] + 1;
                    }
                }
                $rec = [
                    'templateKey' => $key,
                    'version' => $ver,
                    'name' => is_string($payload['name'] ?? null) ? $payload['name'] : $key,
                    'htmlTemplate' => is_string($payload['htmlTemplate'] ?? null) ? $payload['htmlTemplate'] : '',
                    'createdAt' => $now,
                ];
                $this->pdfTemplates[] = $rec;

                return self::json(201, $rec);
            }
            if ($method === 'GET') {
                $flt = is_string($query['templateKey'] ?? null) ? $query['templateKey'] : '';
                $list = $flt === '' ? $this->pdfTemplates : array_values(array_filter($this->pdfTemplates, static fn (array $t): bool => ($t['templateKey'] ?? null) === $flt));

                return self::json(200, ['templates' => $list]);
            }
        }
        if ($method === 'POST' && preg_match('#^/api/v1/processing/environments/([^/]+)/pdf/render$#', $path) === 1) {
            $pdf = "%PDF-1.4\n%fake-pdf\n%%EOF\n";
            $tkey = is_string($payload['templateKey'] ?? null) ? $payload['templateKey'] : 'doc';

            return self::json(200, [
                'templateKey' => $tkey,
                'version' => is_int($payload['version'] ?? null) ? $payload['version'] : 1,
                'filename' => is_string($payload['filename'] ?? null) ? $payload['filename'] : $tkey . '.pdf',
                'contentType' => 'application/pdf',
                'byteSize' => strlen($pdf),
                'pdfBase64' => base64_encode($pdf),
            ]);
        }
        if (preg_match('#^/api/v1/processing/environments/([^/]+)/organisations/([^/]+)/(.*)$#', $path, $m) === 1) {
            return $this->handleProcessingOrg($method, rawurldecode($m[2]), $m[3], $payload, $now);
        }

        return null;
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{status:int, body:string, headers:array<string, string>}|null
     */
    private function handleProcessingOrg(string $method, string $orgId, string $rest, array $payload, string $now): ?array
    {
        if ($rest === 'search/documents' && $method === 'PUT') {
            $docs = is_array($payload['documents'] ?? null) ? $payload['documents'] : [];
            foreach ($docs as $d) {
                if (is_array($d) && !is_array($d['requiredPermissions'] ?? null)) {
                    return self::problem(
                        422,
                        'search_permissions_required',
                        'every document must set requiredPermissions; use [] to show it to the whole organisation',
                    );
                }
            }
            foreach ($docs as $d) {
                if (is_array($d) && is_string($d['docId'] ?? null)) {
                    $this->searchDocsByOrg[$orgId][$d['docId']] = $d;
                }
            }

            return self::json(200, ['indexed' => count($docs)]);
        }
        if ($method === 'DELETE' && preg_match('#^search/documents/([^/]+)$#', $rest, $m) === 1) {
            unset($this->searchDocsByOrg[$orgId][rawurldecode($m[1])]);

            return self::noContent();
        }
        if ($rest === 'search/query' && $method === 'POST') {
            $needle = strtolower(is_string($payload['query'] ?? null) ? $payload['query'] : '');
            $caller = is_array($payload['callerPermissions'] ?? null) ? $payload['callerPermissions'] : [];
            $hits = [];
            foreach ($this->searchDocsByOrg[$orgId] ?? [] as $d) {
                $req = is_array($d['requiredPermissions'] ?? null) ? $d['requiredPermissions'] : [];
                if (array_diff($req, $caller) !== []) {
                    continue;
                }
                $hay = strtolower((is_string($d['title'] ?? null) ? $d['title'] : '') . ' ' . (is_string($d['body'] ?? null) ? $d['body'] : ''));
                if ($needle !== '' && !str_contains($hay, $needle)) {
                    continue;
                }
                $hits[] = [
                    'docId' => $d['docId'],
                    'entityType' => $d['entityType'],
                    'title' => $d['title'],
                    'snippet' => $d['body'],
                    'score' => 1.0,
                    'updatedAt' => $now,
                ];
            }

            return self::json(200, ['hits' => $hits, 'total' => count($hits)]);
        }
        if ($rest === 'imports' && $method === 'POST') {
            $impId = $this->nextId('01950000-0000-7000-8e00');
            $content = is_string($payload['csvContent'] ?? null) ? trim($payload['csvContent']) : '';
            $lines = $content === '' ? [] : preg_split('/\r?\n/', $content);
            $lines = is_array($lines) ? $lines : [];
            $headers = $lines !== [] ? str_getcsv($lines[0], ',', '"', '') : [];
            $rows = [];
            for ($i = 1; $i < count($lines); $i++) {
                $vals = str_getcsv($lines[$i], ',', '"', '');
                $raw = [];
                foreach ($headers as $j => $h) {
                    $raw[(string) $h] = (string) ($vals[$j] ?? '');
                }
                $rows[] = ['rowNumber' => $i, 'raw' => $raw, 'mapped' => $raw, 'errors' => [], 'valid' => true];
            }
            $mapping = is_array($payload['mapping'] ?? null) ? $payload['mapping'] : [];
            $detail = [
                'importId' => $impId,
                'filename' => is_string($payload['filename'] ?? null) ? $payload['filename'] : 'import.csv',
                'status' => 'staged',
                'headers' => $headers,
                'mapping' => $mapping === [] ? (object) [] : $mapping,
                'schema' => is_array($payload['schema'] ?? null) ? $payload['schema'] : [],
                'totalRows' => count($rows),
                'validRows' => count($rows),
                'errorRows' => 0,
                'rows' => $rows,
                'createdAt' => $now,
                'updatedAt' => $now,
            ];
            $this->importsByOrg[$orgId][$impId] = $detail;

            return self::json(201, $detail);
        }
        if ($method === 'GET' && preg_match('#^imports/([^/]+)$#', $rest, $m) === 1) {
            $detail = $this->importsByOrg[$orgId][rawurldecode($m[1])] ?? null;

            return $detail !== null ? self::json(200, $detail) : self::notFound('import not found');
        }
        if ($method === 'PUT' && preg_match('#^imports/([^/]+)/mapping$#', $rest, $m) === 1) {
            $impId = rawurldecode($m[1]);
            if (!isset($this->importsByOrg[$orgId][$impId])) {
                return self::notFound('import not found');
            }
            $mapping = is_array($payload['mapping'] ?? null) ? $payload['mapping'] : [];
            $this->importsByOrg[$orgId][$impId]['mapping'] = $mapping === [] ? (object) [] : $mapping;
            $this->importsByOrg[$orgId][$impId]['updatedAt'] = $now;

            return self::json(200, $this->importsByOrg[$orgId][$impId]);
        }
        if ($method === 'PATCH' && preg_match('#^imports/([^/]+)/rows$#', $rest, $m) === 1) {
            $impId = rawurldecode($m[1]);
            if (!isset($this->importsByOrg[$orgId][$impId])) {
                return self::notFound('import not found');
            }
            $this->importsByOrg[$orgId][$impId]['updatedAt'] = $now;

            return self::json(200, $this->importsByOrg[$orgId][$impId]);
        }
        if ($method === 'POST' && preg_match('#^imports/([^/]+)/commit$#', $rest, $m) === 1) {
            $impId = rawurldecode($m[1]);
            if (!isset($this->importsByOrg[$orgId][$impId])) {
                return self::notFound('import not found');
            }
            $this->importsByOrg[$orgId][$impId]['status'] = 'committed';
            $this->importsByOrg[$orgId][$impId]['committedAt'] = $now;

            return self::json(200, [
                'importId' => $impId,
                'batchId' => $this->nextId('01950000-0000-7000-8f00'),
                'status' => 'committed',
                'committedRows' => $this->importsByOrg[$orgId][$impId]['validRows'],
                'skippedRows' => $this->importsByOrg[$orgId][$impId]['errorRows'],
                'committedAt' => $now,
            ]);
        }
        if ($method === 'POST' && preg_match('#^imports/([^/]+)/undo$#', $rest, $m) === 1) {
            $impId = rawurldecode($m[1]);
            if (!isset($this->importsByOrg[$orgId][$impId])) {
                return self::notFound('import not found');
            }
            $this->importsByOrg[$orgId][$impId]['status'] = 'undone';
            $this->importsByOrg[$orgId][$impId]['undoneAt'] = $now;

            return self::json(200, [
                'importId' => $impId,
                'status' => 'undone',
                'undoneRows' => $this->importsByOrg[$orgId][$impId]['validRows'],
                'undoneAt' => $now,
            ]);
        }
        if ($rest === 'exports/csv' && $method === 'POST') {
            $cols = is_array($payload['columns'] ?? null) ? array_values($payload['columns']) : [];
            $rows = is_array($payload['rows'] ?? null) ? $payload['rows'] : [];
            $neutralize = (bool) ($payload['neutralizeFormulas'] ?? false);
            $lines = [implode(',', array_map(static fn (mixed $c): string => is_scalar($c) ? (string) $c : '', $cols))];
            foreach ($rows as $row) {
                if (!is_array($row)) {
                    continue;
                }
                $vals = [];
                foreach ($cols as $col) {
                    $key = is_scalar($col) ? (string) $col : '';
                    $rawVal = $row[$key] ?? '';
                    $s = is_scalar($rawVal) ? (string) $rawVal : '';
                    if ($neutralize && $s !== '' && str_contains('=+-@', $s[0])) {
                        $s = "'" . $s;
                    }
                    $vals[] = preg_match('/[,"\n]/', $s) === 1 ? '"' . str_replace('"', '""', $s) . '"' : $s;
                }
                $lines[] = implode(',', $vals);
            }

            return [
                'status' => 200,
                'body' => implode("\n", $lines) . "\n",
                'headers' => ['content-type' => 'text/csv; charset=utf-8'],
            ];
        }

        return null;
    }

    private function nextId(string $prefix): string
    {
        $this->seq++;

        return sprintf('%s-%012d', $prefix, $this->seq);
    }

    /**
     * @param array<string, mixed>|string|null $body
     * @return array<string, mixed>
     */
    private static function decodeBody(array|string|null $body): array
    {
        if (is_array($body)) {
            $normalised = json_decode(json_encode($body, JSON_THROW_ON_ERROR), true);

            return is_array($normalised) ? $normalised : [];
        }
        if (is_string($body) && $body !== '') {
            $decoded = json_decode($body, true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        return [];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    private static function json(int $status, array $body): array
    {
        return [
            'status' => $status,
            'body' => json_encode($body, JSON_THROW_ON_ERROR),
            'headers' => ['content-type' => 'application/json'],
        ];
    }

    /** @return array{status:int, body:string, headers:array<string, string>} */
    private static function noContent(): array
    {
        return ['status' => 204, 'body' => '', 'headers' => []];
    }

    /** @return array{status:int, body:string, headers:array<string, string>} */
    private static function notFound(string $detail): array
    {
        return [
            'status' => 404,
            'body' => json_encode(['status' => 404, 'code' => 'not_found', 'detail' => $detail], JSON_THROW_ON_ERROR),
            'headers' => ['content-type' => 'application/problem+json'],
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    private function routeNotify(string $envId, array $payload, string $now): array
    {
        $channels = self::resolveCandidateChannels($payload['preferredChannels'] ?? null);
        $sub = is_string($payload['recipientSubject'] ?? null) ? $payload['recipientSubject'] : '';
        $prefs = $this->prefsBySub[$sub] ?? null;
        $urgent = (bool) ($payload['urgent'] ?? false);
        $quiet = $this->quietHoursWindow($prefs);
        if ($quiet['active'] && !$urgent && self::hasExternalChannel($channels)) {
            return $this->deferNotifyForQuietHours($envId, $payload, $prefs, $channels, $now, $quiet['delayedUntil']);
        }

        return $this->dispatchNotifyImmediate($envId, $payload, $prefs, $channels, $now);
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed>|null $prefs
     * @param list<string> $channels
     * @return array<string, mixed>
     */
    private function deferNotifyForQuietHours(
        string $envId,
        array $payload,
        ?array $prefs,
        array $channels,
        string $now,
        string $delayedUntil,
    ): array {
        $attempts = [];
        $chosenChannel = '';
        $notificationId = '';
        $externalScheduled = false;
        $inAppDelivered = false;

        foreach ($channels as $ch) {
            if (!self::channelEnabled($prefs, $ch)) {
                $attempts[] = ['channel' => $ch, 'outcome' => 'skipped', 'reason' => 'disabled_by_preference'];
                continue;
            }
            if ($ch === 'in_app') {
                $itemId = $this->insertInApp($envId, $payload, $now);
                $inAppDelivered = true;
                $notificationId = $itemId;
                if ($chosenChannel === '') {
                    $chosenChannel = 'in_app';
                }
                $attempts[] = ['channel' => 'in_app', 'outcome' => 'delivered', 'deliveryId' => $itemId];
                continue;
            }
            if ($ch === 'email' || $ch === 'sms') {
                if ($externalScheduled) {
                    continue;
                }
                $reason = self::externalPrereqFailure($payload, $ch);
                if ($reason !== '') {
                    $attempts[] = ['channel' => $ch, 'outcome' => 'skipped', 'reason' => $reason];
                    continue;
                }
                $deliveryId = $this->nextId('01950000-0000-7000-8900');
                $externalScheduled = true;
                if ($chosenChannel === '') {
                    $chosenChannel = $ch;
                }
                if ($notificationId === '') {
                    $notificationId = $deliveryId;
                }
                $attempts[] = [
                    'channel' => $ch,
                    'outcome' => 'deferred_quiet_hours',
                    'reason' => 'quiet_hours',
                    'deliveryId' => $deliveryId,
                ];
                continue;
            }
            $attempts[] = ['channel' => $ch, 'outcome' => 'skipped', 'reason' => 'unsupported_channel'];
        }

        if ($externalScheduled) {
            return [
                'status' => 'deferred_quiet_hours',
                'chosenChannel' => $chosenChannel,
                'notificationId' => $notificationId,
                'delayedUntil' => $delayedUntil,
                'attempts' => $attempts,
            ];
        }
        if ($inAppDelivered) {
            return [
                'status' => 'delivered',
                'chosenChannel' => 'in_app',
                'notificationId' => $notificationId,
                'attempts' => $attempts,
            ];
        }

        return [
            'status' => 'failed',
            'chosenChannel' => '',
            'notificationId' => '',
            'attempts' => $attempts,
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed>|null $prefs
     * @param list<string> $channels
     * @return array<string, mixed>
     */
    private function dispatchNotifyImmediate(
        string $envId,
        array $payload,
        ?array $prefs,
        array $channels,
        string $now,
    ): array {
        $attempts = [];
        foreach ($channels as $ch) {
            if (!self::channelEnabled($prefs, $ch)) {
                $attempts[] = ['channel' => $ch, 'outcome' => 'skipped', 'reason' => 'disabled_by_preference'];
                continue;
            }
            if ($ch === 'in_app') {
                $itemId = $this->insertInApp($envId, $payload, $now);
                $attempts[] = ['channel' => 'in_app', 'outcome' => 'delivered', 'deliveryId' => $itemId];

                return [
                    'status' => 'delivered',
                    'chosenChannel' => 'in_app',
                    'notificationId' => $itemId,
                    'attempts' => $attempts,
                ];
            }
            if ($ch === 'email' || $ch === 'sms') {
                $reason = self::externalPrereqFailure($payload, $ch);
                if ($reason !== '') {
                    $attempts[] = ['channel' => $ch, 'outcome' => 'skipped', 'reason' => $reason];
                    continue;
                }
                $deliveryId = $this->nextId('01950000-0000-7000-8900');
                $attempts[] = ['channel' => $ch, 'outcome' => 'queued', 'deliveryId' => $deliveryId];

                return [
                    'status' => 'queued',
                    'chosenChannel' => $ch,
                    'notificationId' => $deliveryId,
                    'attempts' => $attempts,
                ];
            }
            $attempts[] = ['channel' => $ch, 'outcome' => 'skipped', 'reason' => 'unsupported_channel'];
        }

        return [
            'status' => 'failed',
            'chosenChannel' => '',
            'notificationId' => '',
            'attempts' => $attempts,
        ];
    }

    /** @param array<string, mixed> $payload */
    private function insertInApp(string $envId, array $payload, string $now): string
    {
        $nid = $this->nextId('01950000-0000-7000-8900');
        $sub = is_string($payload['recipientSubject'] ?? null) ? $payload['recipientSubject'] : '';
        $this->inboxBySub[$sub][] = [
            'id' => $nid,
            'environmentId' => $envId,
            'recipientSubject' => $sub,
            'eventKey' => is_string($payload['eventKey'] ?? null) ? $payload['eventKey'] : '',
            'title' => is_string($payload['title'] ?? null) ? $payload['title'] : '',
            'body' => is_string($payload['body'] ?? null) ? $payload['body'] : '',
            'urgent' => (bool) ($payload['urgent'] ?? false),
            'createdAt' => $now,
        ];

        return $nid;
    }

    /** @return list<string> */
    private static function resolveCandidateChannels(mixed $preferred): array
    {
        $out = [];
        if (is_array($preferred)) {
            foreach ($preferred as $raw) {
                $ch = is_string($raw) ? trim($raw) : '';
                if ($ch !== '' && !in_array($ch, $out, true)) {
                    $out[] = $ch;
                }
            }
        }

        return $out !== [] ? $out : ['in_app', 'email', 'sms'];
    }

    /** @param list<string> $channels */
    private static function hasExternalChannel(array $channels): bool
    {
        return in_array('email', $channels, true) || in_array('sms', $channels, true);
    }

    /** @param array<string, mixed>|null $prefs */
    private static function channelEnabled(?array $prefs, string $ch): bool
    {
        if ($prefs === null) {
            return $ch !== 'push';
        }
        $channelPrefs = $prefs['channelPrefs'] ?? null;
        if (is_array($channelPrefs) && array_key_exists($ch, $channelPrefs)) {
            return (bool) $channelPrefs[$ch];
        }

        return $ch !== 'push';
    }

    /** @param array<string, mixed> $payload */
    private static function externalPrereqFailure(array $payload, string $ch): string
    {
        $templateKey = is_string($payload['templateKey'] ?? null) ? trim($payload['templateKey']) : '';
        $body = is_string($payload['body'] ?? null) ? trim($payload['body']) : '';
        if ($ch === 'email') {
            $email = is_string($payload['recipientEmail'] ?? null) ? trim($payload['recipientEmail']) : '';
            if ($email === '') {
                return 'missing_recipient_email';
            }
            if ($templateKey === '' && $body === '') {
                return 'missing_template';
            }

            return '';
        }
        if ($ch === 'sms') {
            $phone = is_string($payload['recipientPhone'] ?? null) ? trim($payload['recipientPhone']) : '';
            if ($phone === '') {
                return 'missing_recipient_phone';
            }
            if ($templateKey === '' && $body === '') {
                return 'missing_template';
            }

            return '';
        }

        return 'unsupported_channel';
    }

    /** @return array{hour:int, minute:int}|null */
    private static function parseClock(string $raw): ?array
    {
        $trimmed = trim($raw);
        if (preg_match('/^(\d{2}):(\d{2})$/', $trimmed, $m) !== 1) {
            return null;
        }
        $hour = (int) $m[1];
        $minute = (int) $m[2];
        if ($hour < 0 || $hour > 23 || $minute < 0 || $minute > 59) {
            return null;
        }

        return ['hour' => $hour, 'minute' => $minute];
    }

    /**
     * @param array<string, mixed>|null $prefs
     * @return array{active:bool, delayedUntil:string}
     */
    private function quietHoursWindow(?array $prefs): array
    {
        if ($prefs === null || !((bool) ($prefs['quietHoursEnabled'] ?? false))) {
            return ['active' => false, 'delayedUntil' => ''];
        }
        $startRaw = is_string($prefs['quietHoursStart'] ?? null) ? trim($prefs['quietHoursStart']) : '';
        $endRaw = is_string($prefs['quietHoursEnd'] ?? null) ? trim($prefs['quietHoursEnd']) : '';
        $nowUtc = (new \DateTimeImmutable('@' . ($this->clock)()))->setTimezone(new \DateTimeZone('UTC'));
        if ($startRaw === '' || $endRaw === '') {
            return ['active' => true, 'delayedUntil' => $nowUtc->modify('+8 hours')->format('Y-m-d\TH:i:s\Z')];
        }
        $start = self::parseClock($startRaw);
        $end = self::parseClock($endRaw);
        if ($start === null || $end === null) {
            return ['active' => false, 'delayedUntil' => ''];
        }
        $startMins = $start['hour'] * 60 + $start['minute'];
        $endMins = $end['hour'] * 60 + $end['minute'];
        if ($startMins === $endMins) {
            return ['active' => false, 'delayedUntil' => ''];
        }
        $tzName = is_string($prefs['timezone'] ?? null) && trim($prefs['timezone']) !== '' ? trim($prefs['timezone']) : 'UTC';
        try {
            $tz = new \DateTimeZone($tzName);
        } catch (\Exception) {
            $tz = new \DateTimeZone('UTC');
        }
        $localNow = $nowUtc->setTimezone($tz);
        $nowMins = ((int) $localNow->format('G')) * 60 + (int) $localNow->format('i');
        if ($startMins < $endMins) {
            if ($nowMins >= $startMins && $nowMins < $endMins) {
                $endDt = $localNow->setTime($end['hour'], $end['minute'], 0)->setTimezone(new \DateTimeZone('UTC'));

                return ['active' => true, 'delayedUntil' => $endDt->format('Y-m-d\TH:i:s\Z')];
            }

            return ['active' => false, 'delayedUntil' => ''];
        }
        if ($nowMins >= $startMins) {
            $endDt = $localNow->modify('+1 day')->setTime($end['hour'], $end['minute'], 0)->setTimezone(new \DateTimeZone('UTC'));

            return ['active' => true, 'delayedUntil' => $endDt->format('Y-m-d\TH:i:s\Z')];
        }
        if ($nowMins < $endMins) {
            $endDt = $localNow->setTime($end['hour'], $end['minute'], 0)->setTimezone(new \DateTimeZone('UTC'));

            return ['active' => true, 'delayedUntil' => $endDt->format('Y-m-d\TH:i:s\Z')];
        }

        return ['active' => false, 'delayedUntil' => ''];
    }

    /** Puts a durable job in a status that only Custd's runner sets. */
    public function setJobStatus(string $jobId, string $status): void
    {
        if (!isset($this->jobs[$jobId])) {
            throw new \InvalidArgumentException("fake custd has no durable job {$jobId}");
        }
        $this->jobs[$jobId]['status'] = $status;
        $this->jobs[$jobId]['updatedAt'] = $this->isoTime();
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    private function enqueueJob(string $envId, array $payload, string $now): array
    {
        if (self::hasNul($payload['idempotencyKey'] ?? null) || self::hasNul($payload['payload'] ?? null)) {
            return self::invalid('invalid durable job request: idempotencyKey and payload must not contain a NUL character');
        }
        $text = static fn (string $field): string => is_string($payload[$field] ?? null) ? trim($payload[$field]) : '';
        $jobPayload = is_array($payload['payload'] ?? null) ? self::sortKeys($payload['payload']) : [];
        $maxAttempts = $payload['maxAttempts'] ?? null;
        $job = array_filter([
            'environmentId' => $envId,
            'organisationId' => $text('organisationId'),
            'jobKey' => $text('jobKey'),
            'targetUrl' => $text('targetUrl'),
            'idempotencyKey' => $text('idempotencyKey'),
            'payload' => $jobPayload,
        ], static fn (string|array $value): bool => $value !== '' && $value !== []) + [
            'jobKey' => '',
            'targetUrl' => '',
            'status' => 'queued',
            'attempts' => 0,
            'maxAttempts' => is_int($maxAttempts) && $maxAttempts > 0 ? $maxAttempts : 5,
            'runAfter' => $text('runAfter') !== '' ? $text('runAfter') : $now,
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        foreach (isset($job['idempotencyKey']) ? $this->jobs : [] as $existing) {
            if ($existing['environmentId'] !== $envId || ($existing['idempotencyKey'] ?? null) !== $job['idempotencyKey']) {
                continue;
            }
            foreach (['jobKey', 'targetUrl', 'organisationId', 'payload'] as $field) {
                if (($existing[$field] ?? null) !== ($job[$field] ?? null)) {
                    return self::jobConflict(Problem::DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE, 'durable job idempotency key conflict');
                }
            }

            return self::json(200, $existing);
        }
        $job['id'] = $this->nextId('01950000-0000-7000-8a00');
        $this->jobs[$job['id']] = $job;

        return self::json(201, $job);
    }

    /**
     * Object keys in one order, so two payloads with the same content are identical.
     *
     * @param array<array-key, mixed> $value
     * @return array<array-key, mixed>
     */
    private static function sortKeys(array $value): array
    {
        ksort($value);

        return array_map(static fn (mixed $item): mixed => is_array($item) ? self::sortKeys($item) : $item, $value);
    }

    /** @return array{status:int, body:string, headers:array<string, string>} */
    private function cancelJob(string $jobId, string $now): array
    {
        $status = $this->jobs[$jobId]['status'];
        if (!in_array($status, ['queued', 'needs_attention', 'cancelled'], true)) {
            return self::jobConflict(Problem::DURABLE_JOB_NOT_CANCELLABLE_CODE, "durable job state conflict: job in status \"{$status}\" cannot be cancelled");
        }
        if ($status !== 'cancelled') {
            $this->jobs[$jobId] = ['status' => 'cancelled', 'updatedAt' => $now] + $this->jobs[$jobId];
        }

        return self::json(200, $this->jobs[$jobId]);
    }

    /** @return array{status:int, body:string, headers:array<string, string>} */
    private function retryJob(string $jobId, string $now): array
    {
        if ($this->jobs[$jobId]['status'] !== 'needs_attention') {
            return self::jobConflict(Problem::DURABLE_JOB_NOT_RETRYABLE_CODE, 'durable job state conflict: only needs_attention jobs can be retried');
        }
        $this->jobs[$jobId] = ['status' => 'queued', 'attempts' => 0, 'runAfter' => $now, 'updatedAt' => $now]
            + $this->jobs[$jobId];

        return self::json(200, $this->jobs[$jobId]);
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    private function rotateJobSigningSecret(array $payload): array
    {
        $revoke = ($payload['revokePrevious'] ?? false) === true;
        if ($this->previousSecretIsActive() && !$revoke && ($payload['force'] ?? false) !== true) {
            return self::jobConflict(Problem::SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE, 'signing_secret_rotation_in_progress: previous secret grace window is active; '
                . 'pass force=true to overwrite or revokePrevious=true to revoke');
        }
        $this->previousJobSigningSecret = $revoke ? null : $this->jobSigningSecret;
        $this->previousJobSigningSecretExpiresAt = $revoke ? 0 : ($this->clock)() + 86400;
        $this->jobSigningSecret = 'jobsec_' . $this->nextId('rotated');

        return $this->jobSigningSecretResponse();
    }

    private function previousSecretIsActive(): bool
    {
        return $this->previousJobSigningSecretExpiresAt > ($this->clock)();
    }

    /** @return array{status:int, body:string, headers:array<string, string>} */
    private function jobSigningSecretResponse(): array
    {
        $payload = ['signingSecret' => $this->jobSigningSecret];
        if ($this->previousSecretIsActive()) {
            $payload['previousSigningSecret'] = $this->previousJobSigningSecret;
            $payload['previousSigningSecretExpiresAt'] = gmdate('Y-m-d\TH:i:s\Z', $this->previousJobSigningSecretExpiresAt);
        }

        return self::json(200, $payload);
    }

    private function isoTime(int $secondsAhead = 0): string
    {
        return gmdate('Y-m-d\TH:i:s\Z', ($this->clock)() + $secondsAhead);
    }

    /**
     * A job or webhook request Custd's notification service cannot accept.
     *
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    private static function invalid(string $detail): array
    {
        return self::json(422, ['success' => false, 'detail' => $detail]);
    }

    /** Whether a string, or any string or object key inside a decoded JSON value, holds a NUL. */
    private static function hasNul(mixed $value): bool
    {
        if (!is_array($value)) {
            return is_string($value) && str_contains($value, "\0");
        }
        foreach ($value as $key => $item) {
            if (self::hasNul($key) || self::hasNul($item)) {
                return true;
            }
        }

        return false;
    }

    /**
     * A refused durable job call, as Custd's notification service answers it.
     *
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    private static function jobConflict(string $code, string $detail): array
    {
        return self::json(409, ['success' => false, 'code' => $code, 'detail' => $detail]);
    }
}
