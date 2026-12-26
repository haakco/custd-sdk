<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\OrgInvitationCreateRequest;
use HaakCo\Custd\Admin\App\OrgMemberRolesUpdateRequest;
use HaakCo\Custd\AppNotifications\UpdatePreferencesRequest;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use HaakCo\Custd\Auth\ApplicationTokenKeysUnavailableException;
use HaakCo\Custd\Auth\ApplicationTokenRefusedException;
use HaakCo\Custd\Auth\ApplicationTokenVerifier;

/**
 * Gives a signed-in app user the Custd screens of their own organisation:
 * organisations, team, inbox, notification preferences, plan and CSV imports.
 *
 * Mount it in your app server under AppUserGateway::PREFIX. The person,
 * environment and organisation always come from the verified token, never from
 * the request, and only its fixed routes exist.
 */
final readonly class AppUserGateway
{
    /** Where the Custd React components expect the gateway. */
    public const PREFIX = '/api/custd';

    private const ADMINISTRATOR_ROLE = 'administrator';
    private const DEFAULT_IMPORT_ROLES = [self::ADMINISTRATOR_ROLE, 'member'];
    /** Fields that hold a JSON object, which PHP would otherwise write as [] when empty. */
    private const MAP_FIELDS = ['mapping', 'mapped', 'raw', 'limits', 'metadata', 'channelPrefs'];

    private ApplicationTokenVerifier $verifier;

    /** @var list<AppUserGatewayRoute> */
    private array $routes;

    public function __construct(
        private Client $app,
        private AppUserGatewayImports $imports = new AppUserGatewayImports(),
        ?ApplicationTokenVerifier $verifier = null,
    ) {
        $this->verifier = $verifier ?? $app->verifier();
        $this->routes = [
            ...$this->teamRoutes(),
            ...$this->personalRoutes(),
            ...(new AppUserImportRoutes($app->imports, $imports))->routes(),
        ];
    }

    /** Answers one request. A refusal or failure is a response with "error" and "message". */
    public function handle(AppUserGatewayRequest $request): AppUserGatewayResponse
    {
        try {
            return $this->answer($request);
        } catch (\Exception $error) {
            return AppUserGatewayRefusal::from($error)->response();
        }
    }

    private function answer(AppUserGatewayRequest $request): AppUserGatewayResponse
    {
        [$route, $id] = $this->match(strtoupper($request->method), $request->path);
        $principal = $this->authenticate($request->bearerToken);
        if ($route->imports && !$this->mayImport($principal)) {
            throw new AppUserGatewayRefusal(403, 'import_not_allowed');
        }
        if (strlen($request->body) > $route->maxBodyBytes) {
            throw new AppUserGatewayRefusal(413, 'body_too_large');
        }
        $result = ($route->run)(AppUserGatewayCall::parse($principal, $id, $request->query, $request->body));
        if ($result === null) {
            return new AppUserGatewayResponse(204, '');
        }

        return new AppUserGatewayResponse($route->status, json_encode(self::view($result), JSON_THROW_ON_ERROR));
    }

    /** @return array{AppUserGatewayRoute, string} */
    private function match(string $method, string $path): array
    {
        foreach ($this->routes as $route) {
            $id = $route->match($method, $path);
            if ($id !== null) {
                return [$route, $id];
            }
        }
        throw new AppUserGatewayRefusal(404, 'not_found');
    }

    private function authenticate(#[\SensitiveParameter] string $token): ApplicationPrincipal
    {
        try {
            return $this->verifier->verify($token);
        } catch (ApplicationTokenRefusedException) {
            throw new AppUserGatewayRefusal(401, 'unauthorized');
        } catch (ApplicationTokenKeysUnavailableException) {
            throw new AppUserGatewayRefusal(503, 'sign_in_unavailable');
        }
    }

    private function mayImport(ApplicationPrincipal $principal): bool
    {
        $roles = $this->imports->roles ?? ($this->imports->permissions === [] ? self::DEFAULT_IMPORT_ROLES : []);

        return array_intersect($roles, [$principal->role, ...$principal->roles]) !== []
            || $principal->hasAnyPermission(...$this->imports->permissions);
    }

    /** @return list<AppUserGatewayRoute> */
    private function teamRoutes(): array
    {
        $teams = $this->app->teams;

        return [
            new AppUserGatewayRoute('GET', '/organisations', fn (AppUserGatewayCall $call): object => (object) [
                ...get_object_vars($teams->listPrincipalOrganisations($call->principal->subject)),
                'currentOrganisationId' => $call->principal->organisationId,
            ]),
            new AppUserGatewayRoute(
                'GET',
                '/team/members',
                fn (AppUserGatewayCall $call): object => $teams->listMembers($call->principal->organisationId),
            ),
            new AppUserGatewayRoute('POST', '/team/invitations', $this->invite(...), status: 201),
            new AppUserGatewayRoute('DELETE', '/team/invitations/*', $this->revokeInvitation(...)),
            new AppUserGatewayRoute('PUT', '/team/members/*/roles', $this->updateRoles(...)),
            new AppUserGatewayRoute('DELETE', '/team/members/*', $this->removeMember(...)),
        ];
    }

    private function invite(AppUserGatewayCall $call): object
    {
        $created = $this->app->teams->createInvitation(
            $call->principal->organisationId,
            new OrgInvitationCreateRequest(
                email: $call->string('email'),
                role: $call->optionalString('role'),
                roles: $call->optionalStrings('roles'),
                actorSubject: $call->principal->subject,
            ),
        );

        // Custd emails the invitation. Its token would let the inviter accept as the invited person.
        return (object) ['invitation' => $created->invitation, 'expiresAt' => $created->expiresAt];
    }

    private function revokeInvitation(AppUserGatewayCall $call): null
    {
        if (!in_array(self::ADMINISTRATOR_ROLE, [$call->principal->role, ...$call->principal->roles], true)) {
            throw new AppUserGatewayRefusal(403, 'privilege_escalation_refused');
        }
        $this->app->teams->revokeInvitation($call->principal->organisationId, $call->id);

        return null;
    }

    private function updateRoles(AppUserGatewayCall $call): object
    {
        return $this->app->teams->updateMemberRoles(
            $call->principal->organisationId,
            $call->id,
            new OrgMemberRolesUpdateRequest(
                role: $call->optionalString('role'),
                roles: $call->optionalStrings('roles'),
                actorSubject: $call->principal->subject,
            ),
        );
    }

    private function removeMember(AppUserGatewayCall $call): null
    {
        $this->app->teams->removeMember($call->principal->organisationId, $call->id, $call->principal->subject);

        return null;
    }

    /** @return list<AppUserGatewayRoute> */
    private function personalRoutes(): array
    {
        $inbox = $this->app->inbox;
        $entitlements = $this->app->entitlements;

        return [
            new AppUserGatewayRoute('GET', '/notifications/inbox', fn (AppUserGatewayCall $call): object => $inbox->list(
                $call->principal->subject,
                $call->principal->organisationId,
                $call->flag('unreadOnly'),
                $call->number('limit'),
            )),
            new AppUserGatewayRoute(
                'POST',
                '/notifications/inbox/*/read',
                fn (AppUserGatewayCall $call): object => $inbox->markRead($call->principal->subject, $call->id),
            ),
            new AppUserGatewayRoute(
                'POST',
                '/notifications/inbox/read-all',
                fn (AppUserGatewayCall $call): object => $inbox->markAllRead(
                    $call->principal->subject,
                    organisationId: $call->principal->organisationId,
                ),
            ),
            new AppUserGatewayRoute(
                'GET',
                '/notifications/preferences',
                fn (AppUserGatewayCall $call): object => $inbox->getPreferences($call->principal->subject),
            ),
            new AppUserGatewayRoute('PUT', '/notifications/preferences', $this->updatePreferences(...)),
            new AppUserGatewayRoute(
                'GET',
                '/billing/plan',
                fn (AppUserGatewayCall $call): object => $entitlements->getOrgPlan($call->principal->organisationId),
            ),
            new AppUserGatewayRoute(
                'GET',
                '/billing/plans',
                fn (AppUserGatewayCall $call): object => $entitlements->listPlans(),
            ),
        ];
    }

    private function updatePreferences(AppUserGatewayCall $call): object
    {
        return $this->app->inbox->updatePreferences($call->principal->subject, new UpdatePreferencesRequest(
            quietHoursEnabled: $call->boolean('quietHoursEnabled'),
            timezone: $call->string('timezone'),
            channelPrefs: $call->optionalBooleanMap('channelPrefs'),
            locale: $call->optionalString('locale'),
            quietHoursEnd: $call->optionalString('quietHoursEnd'),
            quietHoursStart: $call->optionalString('quietHoursStart'),
        ));
    }

    /** The JSON form of a typed result: absent instead of null, and {} for an empty map. */
    private static function view(mixed $value): mixed
    {
        if (is_array($value)) {
            return array_map(self::view(...), $value);
        }
        if (!is_object($value) || $value instanceof \BackedEnum) {
            return $value;
        }
        $fields = [];
        foreach (get_object_vars($value) as $name => $item) {
            if ($item !== null) {
                $fields[$name] = in_array($name, self::MAP_FIELDS, true) && is_array($item) ? (object) $item : self::view($item);
            }
        }

        return (object) $fields;
    }
}
