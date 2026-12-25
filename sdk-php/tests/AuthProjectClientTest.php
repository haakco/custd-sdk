<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AuthProject\ApplicationPrincipalListItem;
use HaakCo\Custd\Admin\AuthProject\ApplicationPrincipalListQuery;
use HaakCo\Custd\Admin\AuthProject\ApplicationPrincipalListResponse;
use HaakCo\Custd\Admin\AuthProject\ApplicationSessionInventory;
use HaakCo\Custd\Admin\AuthProject\AudienceBinding;
use HaakCo\Custd\Admin\AuthProject\Creation;
use HaakCo\Custd\Admin\AuthProject\CreateRequest;
use HaakCo\Custd\Admin\AuthProject\DesiredState;
use HaakCo\Custd\Admin\AuthProject\DesiredStateRequest;
use HaakCo\Custd\Admin\AuthProject\EnvironmentCreateRequest;
use HaakCo\Custd\Admin\AuthProject\ListResponse;
use HaakCo\Custd\Admin\AuthProject\MembershipRevocation;
use HaakCo\Custd\Admin\AuthProject\MembershipRevokeRequest;
use HaakCo\Custd\Admin\AuthProject\Operation;
use HaakCo\Custd\Admin\AuthProject\Preview;
use HaakCo\Custd\Admin\AuthProject\ProfileField;
use HaakCo\Custd\Admin\AuthProject\RequestOptions;
use HaakCo\Custd\Admin\AuthProject\SessionRevocation;
use HaakCo\Custd\Admin\AuthProject\SessionRevokeRequest;
use HaakCo\Custd\Admin\AuthProject\SessionsRevokeAllRequest;
use HaakCo\Custd\Admin\AuthProject\Status;
use HaakCo\Custd\Admin\AuthProject\Summary;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

final class AuthProjectClientTest extends TestCase
{
    private const OWNING_USER = "01957abc-0000-7000-8000-0000000000aa";
    private const COMPANY_UUID = "01957abc-0000-7000-8000-0000000000bb";

    private const OWNING_USER_HEADER = "X-Custd-Owning-User-UUID";
    /** @return array<string, mixed> */
    private function summary(): array
    {
        return [
            "projectId" => "01957abc-0000-7000-8000-000000000001",
            "slug" => "hosting-eu",
            "name" => "Hosting EU",
            "environmentId" => "01957abc-0000-7000-8000-000000000002",
            "environmentSlug" => "production",
            "purpose" => "production",
            "identityMode" => "isolated",
            "companyUuid" => self::COMPANY_UUID,
            "audienceEntitlementMode" => "organisation_membership",
        ];
    }

    public function testCreatesAProjectWithTheOwningUserHeader(): void
    {
        $calls = [];
        $client = $this->clientWithResponse(
            ["project" => $this->summary(), "operationId" => "op-1", "replayed" => false, "runtimeReady" => true],
            $calls
        );

        $creation = $client->adminAuthProjects()->createProject(
            new CreateRequest(slug: "hosting-eu", name: "Hosting EU", environmentSlug: "production", identityMode: "isolated", audienceEntitlementMode: "organisation_membership"),
            new RequestOptions(owningUserUuid: self::OWNING_USER, idempotencyKey: "idem-1"),
        );

        self::assertSame(["POST"], array_column($calls, "method"));
        self::assertSame(["http://localhost:8080/api/v1/admin/auth-projects"], array_column($calls, "url"));
        self::assertSame("admin-token", $calls[0]["token"]);
        self::assertSame(self::OWNING_USER, $calls[0]["headers"][self::OWNING_USER_HEADER]);
        self::assertSame("idem-1", $calls[0]["headers"]["Idempotency-Key"]);
        self::assertSame(
            ["slug" => "hosting-eu", "name" => "Hosting EU", "environmentSlug" => "production", "identityMode" => "isolated",
                "audienceEntitlementMode" => "organisation_membership"],
            $calls[0]["body"]
        );
        self::assertInstanceOf(Creation::class, $creation);
        self::assertSame("op-1", $creation->operationId);
        self::assertFalse($creation->replayed);
        self::assertTrue($creation->runtimeReady);
        self::assertSame("01957abc-0000-7000-8000-000000000002", $creation->project->environmentId);
        self::assertSame("isolated", $creation->project->identityMode);
    }

    public function testBindsAnUnboundProjectToTheOwnersCompany(): void
    {
        $calls = [];
        $client = $this->clientWithResponse(
            ["projectId" => "project-1", "companyUuid" => self::COMPANY_UUID],
            $calls
        );

        $binding = $client->adminAuthProjects()->bindCompany(
            "project-1",
            new RequestOptions(owningUserUuid: self::OWNING_USER)
        );

        self::assertSame(["POST"], array_column($calls, "method"));
        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/company-binding"],
            array_column($calls, "url")
        );
        self::assertNull($calls[0]["body"], "the service refuses a non-empty binding body");
        self::assertArrayNotHasKey("Idempotency-Key", $calls[0]["headers"]);
        self::assertSame("project-1", $binding->projectId);
        self::assertSame(self::COMPANY_UUID, $binding->companyUuid);
    }

    public function testListsProjectsWithThePagingCursor(): void
    {
        $calls = [];
        $client = $this->clientWithResponse([
            "projects" => [$this->summary()],
            "emptyProjects" => [[
                "projectId" => "01957abc-0000-7000-8000-0000000000e1",
                "slug" => "retired-eu",
                "name" => "Retired",
                "companyUuid" => self::COMPANY_UUID,
            ]],
            "nextAfter" => "cursor-2",
        ], $calls);

        $page = $client->adminAuthProjects()->listProjects(
            "cursor-1",
            new RequestOptions(owningUserUuid: self::OWNING_USER)
        );

        self::assertSame(["GET"], array_column($calls, "method"));
        self::assertSame(["http://localhost:8080/api/v1/admin/auth-projects?after=cursor-1"], array_column($calls, "url"));
        self::assertNull($calls[0]["body"]);
        self::assertSame(self::OWNING_USER, $calls[0]["headers"][self::OWNING_USER_HEADER]);
        self::assertInstanceOf(ListResponse::class, $page);
        self::assertSame("hosting-eu", $page->projects[0]->slug);
        self::assertSame(self::COMPANY_UUID, $page->projects[0]->companyUuid);
        self::assertSame("retired-eu", $page->emptyProjects[0]->slug);
        self::assertSame(self::COMPANY_UUID, $page->emptyProjects[0]->companyUuid);
        self::assertSame("cursor-2", $page->nextAfter);
    }

    public function testListsApplicationPrincipalsWithTheOpaqueCursor(): void
    {
        $calls = [];
        $client = $this->clientWithResponse([
            "principals" => [[
                "principalId" => "01957abc-0000-7000-8000-0000000000c1",
                "directoryId" => "01957abc-0000-7000-8000-0000000000d1",
                "providerSubject" => "subject-1",
                "enabled" => true,
            ]],
            "nextCursor" => "cursor-2",
        ], $calls);

        $page = $client->adminAuthProjects()->listPrincipals(
            "project-1",
            "environment-1",
            new ApplicationPrincipalListQuery(cursor: "cursor-1", limit: 50),
            new RequestOptions(owningUserUuid: self::OWNING_USER),
        );

        self::assertSame(["GET"], array_column($calls, "method"));
        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1"
                . "/principals?limit=50&cursor=cursor-1"],
            array_column($calls, "url")
        );
        self::assertSame(self::OWNING_USER, $calls[0]["headers"][self::OWNING_USER_HEADER]);
        self::assertInstanceOf(ApplicationPrincipalListResponse::class, $page);
        self::assertInstanceOf(ApplicationPrincipalListItem::class, $page->principals[0]);
        self::assertSame("subject-1", $page->principals[0]->providerSubject);
        self::assertTrue($page->principals[0]->enabled);
        self::assertSame("cursor-2", $page->nextCursor);
    }

    public function testListsAnEmptyPrincipalPageWithoutACursor(): void
    {
        $calls = [];
        $client = $this->clientWithResponse(["principals" => []], $calls);

        $page = $client->adminAuthProjects()->listPrincipals("project-1", "environment-1");

        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/principals"],
            array_column($calls, "url")
        );
        self::assertInstanceOf(ApplicationPrincipalListResponse::class, $page);
        self::assertSame([], $page->principals);
        self::assertSame("", $page->nextCursor);
    }

    public function testRoundTripsAnOpaqueCursorUnchanged(): void
    {
        $calls = [];
        $client = $this->clientWithResponse(["principals" => []], $calls);

        $client->adminAuthProjects()->listPrincipals(
            "project-1",
            "environment-1",
            new ApplicationPrincipalListQuery(cursor: " cursor/2?x=+ "),
        );
        $client->adminAuthProjects()->listPrincipals(
            "project-1",
            "environment-1",
            new ApplicationPrincipalListQuery(cursor: "   "),
        );

        $prefix = "http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/principals";
        self::assertSame(
            [$prefix . "?cursor=%20cursor%2F2%3Fx%3D%2B%20", $prefix . "?cursor=%20%20%20"],
            array_column($calls, "url")
        );
    }

    public function testAddsAnEnvironment(): void
    {
        $calls = [];
        $client = $this->clientWithResponse(
            array_merge($this->summary(), ["environmentId" => "env-2", "environmentSlug" => "staging"]),
            $calls
        );

        $environment = $client->adminAuthProjects()->createEnvironment(
            "project-1",
            new EnvironmentCreateRequest(slug: "staging", name: "Staging", identityMode: "isolated", audienceEntitlementMode: "explicit_grants"),
            new RequestOptions(owningUserUuid: self::OWNING_USER),
        );

        self::assertSame(["POST"], array_column($calls, "method"));
        self::assertSame(["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments"], array_column($calls, "url"));
        self::assertSame(
            ["slug" => "staging", "name" => "Staging", "identityMode" => "isolated",
                "audienceEntitlementMode" => "explicit_grants"],
            $calls[0]["body"]
        );
        self::assertInstanceOf(Summary::class, $environment);
        self::assertSame("staging", $environment->environmentSlug);
    }

    public function testListsAPrincipalsSessions(): void
    {
        $calls = [];
        $client = $this->clientWithResponse([
            "projectId" => "project-1",
            "environmentId" => "environment-1",
            "directoryId" => "directory-1",
            "principalId" => "principal-1",
            "sessions" => [[
                "sessionId" => "session-1",
                "active" => true,
                "authenticatedAt" => "2026-10-01T00:00:00Z",
                "authenticatorAssuranceLevel" => "aal1",
                "expiresAt" => "2026-10-01T00:04:30Z",
                "issuedAt" => "2026-10-01T00:00:00Z",
            ]],
        ], $calls);

        $inventory = $client->adminAuthProjects()->listPrincipalSessions(
            "project-1",
            "environment-1",
            "directory-1",
            "subject-1",
            new RequestOptions(owningUserUuid: self::OWNING_USER),
        );

        self::assertSame(["GET"], array_column($calls, "method"));
        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1"
                . "/directories/directory-1/principals/subject-1/sessions"],
            array_column($calls, "url")
        );
        self::assertInstanceOf(ApplicationSessionInventory::class, $inventory);
        self::assertSame("principal-1", $inventory->principalId);
        self::assertSame("session-1", $inventory->sessions[0]->sessionId);
        self::assertTrue($inventory->sessions[0]->active);
        self::assertSame("aal1", $inventory->sessions[0]->authenticatorAssuranceLevel);
    }

    public function testRevokesOneSession(): void
    {
        $calls = [];
        $client = $this->clientWithResponse(
            ["projectId" => "project-1", "directoryId" => "directory-1", "principalId" => "principal-1", "revoked" => 1],
            $calls
        );

        $revocation = $client->adminAuthProjects()->revokePrincipalSession(
            "project-1",
            "environment-1",
            "directory-1",
            "subject-1",
            new SessionRevokeRequest(sessionId: "session-1"),
            new RequestOptions(owningUserUuid: self::OWNING_USER, idempotencyKey: "idem-2"),
        );

        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1"
                . "/directories/directory-1/principals/subject-1/sessions/revoke"],
            array_column($calls, "url")
        );
        self::assertSame(["sessionId" => "session-1"], $calls[0]["body"]);
        self::assertSame("idem-2", $calls[0]["headers"]["Idempotency-Key"]);
        self::assertInstanceOf(SessionRevocation::class, $revocation);
        self::assertSame(1, $revocation->revoked);
    }

    public function testRevokesAllSessionsWithAnExplicitConfirmation(): void
    {
        $calls = [];
        $client = $this->clientWithResponse(
            ["projectId" => "project-1", "directoryId" => "directory-1", "principalId" => "principal-1", "revoked" => 3],
            $calls
        );

        $revocation = $client->adminAuthProjects()->revokePrincipalSessions(
            "project-1",
            "environment-1",
            "directory-1",
            "subject-1",
            new SessionsRevokeAllRequest(confirm: true),
            new RequestOptions(owningUserUuid: self::OWNING_USER, idempotencyKey: "idem-3"),
        );

        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1"
                . "/directories/directory-1/principals/subject-1/sessions/revoke-all"],
            array_column($calls, "url")
        );
        self::assertSame(["confirm" => true], $calls[0]["body"]);
        self::assertSame(3, $revocation->revoked);
    }

    public function testRevokesAMembership(): void
    {
        $calls = [];
        $client = $this->clientWithResponse([
            "projectId" => "project-1",
            "environmentId" => "environment-1",
            "directoryId" => "directory-1",
            "principalId" => "principal-1",
            "organisationId" => "organisation-1",
            "removedAt" => "2026-10-01T00:00:00Z",
            "removed" => true,
        ], $calls);

        $revocation = $client->adminAuthProjects()->revokePrincipalMembership(
            "project-1",
            "environment-1",
            "directory-1",
            "subject-1",
            new MembershipRevokeRequest(organisationId: "organisation-1"),
            new RequestOptions(owningUserUuid: self::OWNING_USER),
        );

        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1"
                . "/directories/directory-1/principals/subject-1/memberships/revoke"],
            array_column($calls, "url")
        );
        self::assertSame(["organisationId" => "organisation-1"], $calls[0]["body"]);
        self::assertInstanceOf(MembershipRevocation::class, $revocation);
        self::assertTrue($revocation->removed);
        self::assertSame("organisation-1", $revocation->organisationId);
    }

    public function testRejectsAMissingIdempotencyKeyBeforeSending(): void
    {
        $calls = [];
        $client = $this->clientWithResponse([], $calls);

        try {
            $client->adminAuthProjects()->createProject(
                new CreateRequest(slug: "hosting-eu", name: "Hosting EU", environmentSlug: "production", identityMode: "isolated", audienceEntitlementMode: "organisation_membership"),
                new RequestOptions(owningUserUuid: self::OWNING_USER),
            );
            self::fail("expected a missing idempotency key to be rejected");
        } catch (\InvalidArgumentException $error) {
            self::assertStringContainsString("idempotency key is required", $error->getMessage());
            self::assertSame([], $calls);
        }
    }

    public function testRejectsAnUnknownIdentityMode(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        new CreateRequest(slug: "hosting-eu", name: "Hosting EU", environmentSlug: "production", identityMode: Unchecked::string("shared-across"), audienceEntitlementMode: "organisation_membership");
    }

    public function testRejectsAnUnknownAudienceEntitlementMode(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        new CreateRequest(slug: "hosting-eu", name: "Hosting EU", environmentSlug: "production", identityMode: "isolated", audienceEntitlementMode: Unchecked::string("optional"));
    }

    public function testOmitsTheOwningUserHeaderForAHumanAdministrator(): void
    {
        $calls = [];
        $client = $this->clientWithResponse(["projects" => [], "emptyProjects" => []], $calls);

        $client->adminAuthProjects()->listProjects();

        self::assertSame(["http://localhost:8080/api/v1/admin/auth-projects"], array_column($calls, "url"));
        self::assertArrayNotHasKey(self::OWNING_USER_HEADER, $calls[0]["headers"]);
    }

    public function testAppliesTheEnvironmentDesiredState(): void
    {
        $calls = [];
        $client = $this->clientWithResponse([
            "id" => "op-1",
            "kind" => "project_auth_config_update",
            "status" => "applied",
            "revision" => 7,
            "idempotencyKey" => "idem-apply",
            "appliedAt" => "2026-10-07T00:00:00Z",
            "replayed" => false,
        ], $calls);

        $operation = $client->adminAuthProjects()->applyEnvironmentDesiredState(
            "project-1",
            "environment-1",
            new DesiredStateRequest(desiredState: $this->desiredState(), expectedRevision: 6),
            new RequestOptions(owningUserUuid: self::OWNING_USER, idempotencyKey: "idem-apply"),
        );

        self::assertSame(["POST"], array_column($calls, "method"));
        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/apply"],
            array_column($calls, "url")
        );
        self::assertSame(self::OWNING_USER, $calls[0]["headers"][self::OWNING_USER_HEADER]);
        self::assertSame("idem-apply", $calls[0]["headers"]["Idempotency-Key"]);
        self::assertSame(6, $calls[0]["body"]["expectedRevision"]);
        self::assertSame("hosting-edge", $calls[0]["body"]["desiredState"]["audiences"][0]["audience"]);
        self::assertSame(
            ["https://app.example.com/callback"],
            $calls[0]["body"]["desiredState"]["audiences"][0]["redirectUris"]
        );
        self::assertInstanceOf(Operation::class, $operation);
        self::assertSame("op-1", $operation->id);
        self::assertSame(7, $operation->revision);
        self::assertFalse($operation->replayed);
    }

    public function testPreviewsTheEnvironmentDesiredState(): void
    {
        $calls = [];
        $client = $this->clientWithResponse([
            "projectId" => "project-1",
            "environmentId" => "environment-1",
            "purpose" => "production",
            "revision" => 7,
            "changes" => [["field" => "desired.audiences", "before" => "[]", "after" => "[hosting-edge]"]],
            "sideEffects" => ["client_registration"],
            "noOp" => false,
        ], $calls);

        $preview = $client->adminAuthProjects()->previewEnvironmentDesiredState(
            "project-1",
            "environment-1",
            new DesiredStateRequest(desiredState: $this->desiredState(), expectedRevision: 6),
            new RequestOptions(owningUserUuid: self::OWNING_USER),
        );

        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/preview"],
            array_column($calls, "url")
        );
        self::assertInstanceOf(Preview::class, $preview);
        self::assertSame("desired.audiences", $preview->changes[0]->field);
        self::assertSame(["client_registration"], $preview->sideEffects);
        self::assertFalse($preview->noOp);
    }

    public function testReadsTheAudienceBindingBackFromEnvironmentStatus(): void
    {
        $calls = [];
        $client = $this->clientWithResponse([
            "projectId" => "project-1",
            "environmentId" => "environment-1",
            "purpose" => "production",
            "revision" => 7,
            "desired" => [
                "identityMode" => "isolated",
                "registrationPolicy" => "invite_only",
                "loginPaused" => false,
                "audiences" => [[
                    "audience" => "hosting-edge",
                    "publicClient" => true,
                    "redirectUris" => ["https://app.example.com/callback"],
                    "postLogoutRedirectUris" => null,
                    "allowedOrigins" => null,
                ]],
                "profileFields" => null,
            ],
            "reconciled" => true,
            "reconcileNote" => "",
            "loginReady" => false,
            "loginNote" => "",
            "recommendations" => ["Set an account return URL."],
            "clientSync" => [
                "clientIds" => ["custd-app-environment-1-hosting-edge"],
                "revision" => 7,
                "checkedAt" => "2026-10-07T00:00:00Z",
                "current" => true,
                "registrations" => [[
                    "audience" => "hosting-edge",
                    "clientId" => "custd-app-environment-1-hosting-edge",
                    "observed" => true,
                ]],
            ],
        ], $calls);

        $status = $client->adminAuthProjects()->getEnvironmentStatus(
            "project-1",
            "environment-1",
            new RequestOptions(owningUserUuid: self::OWNING_USER),
        );

        self::assertSame(["Set an account return URL."], $status->recommendations);
        self::assertSame(["GET"], array_column($calls, "method"));
        self::assertSame(
            ["http://localhost:8080/api/v1/admin/auth-projects/project-1/environments/environment-1/status"],
            array_column($calls, "url")
        );
        self::assertNull($calls[0]["body"]);
        self::assertInstanceOf(Status::class, $status);
        self::assertSame("environment-1", $status->environmentId);
        self::assertSame("hosting-edge", $status->desired->audiences[0]->audience);
        $clientSync = $status->clientSync;
        self::assertNotNull($clientSync);
        self::assertSame("custd-app-environment-1-hosting-edge", $clientSync->registrations[0]->clientId);
    }

    public function testCarriesTheApplicationDisplayNameAndTheSurfaceThatOwnsIt(): void
    {
        $desiredState = DesiredState::fromPayload((object) [
            "identityMode" => "isolated",
            "registrationPolicy" => "invite_only",
            "loginPaused" => false,
            "audiences" => [],
            "profileFields" => [],
            "displayName" => "Acme Portal",
            "displayNameSource" => "application",
        ]);

        self::assertSame("Acme Portal", $desiredState->displayName);
        self::assertSame("application", $desiredState->displayNameSource);
        $payload = $desiredState->serialise();
        self::assertSame("Acme Portal", $payload["displayName"]);
        self::assertSame("application", $payload["displayNameSource"]);
    }

    public function testReadsAnEmptyDisplayNameSourceAsUnknown(): void
    {
        $desiredState = DesiredState::fromPayload((object) [
            "identityMode" => "isolated",
            "registrationPolicy" => "invite_only",
            "displayNameSource" => "",
        ]);

        self::assertNull($desiredState->displayNameSource);
        self::assertArrayNotHasKey("displayNameSource", $desiredState->serialise());
    }

    public function testOmitsAnUnknownDisplayNameSoTheStoredNameSurvives(): void
    {
        $desiredState = DesiredState::fromPayload((object) [
            "identityMode" => "isolated",
            "registrationPolicy" => "invite_only",
            "loginPaused" => false,
            "audiences" => [],
            "profileFields" => [],
        ]);

        self::assertNull($desiredState->displayName);
        self::assertNull($desiredState->displayNameSource);
        $payload = $desiredState->serialise();
        self::assertArrayNotHasKey("displayName", $payload);
        self::assertArrayNotHasKey("displayNameSource", $payload);
    }

    /**
     * The desired state a status reports for a realm nobody has configured, as desiredStateFromStore writes it:
     * every presentation field present, unset ones empty. The accent and method list are read as
     * the values the status sends, so applying the read state again re-sends the same empties and changes nothing.
     */
    public function testReadsAnUntouchedRealmsReportedStateAsTheValuesSent(): void
    {
        $observed = DesiredState::fromPayload(json_decode('{"identityMode":"isolated","registrationPolicy":"invite_only",
            "loginPaused":false,"brandAccent":"","brandMode":"shared","brandPalette":"default",
            "displayName":"","displayNameSource":"application","brandSupportUrl":"","brandPrivacyUrl":"","accountReturnUrl":"","accountReturnLabel":"",
            "audiences":[],"profileFields":[],"signInMethods":[],"applicationSessionPolicy":"offer_remember_me",
            "socialSignIn":{"providers":[]}}', false, flags: JSON_THROW_ON_ERROR));

        self::assertNull($observed->displayName);
        self::assertSame("", $observed->brandAccent);
        self::assertSame("shared", $observed->brandMode);
        self::assertSame("default", $observed->brandPalette);
        self::assertSame([], $observed->signInMethods);
        self::assertFalse($observed->loginPaused);
        self::assertSame([
            "identityMode" => "isolated", "registrationPolicy" => "invite_only", "audiences" => [],
            "loginPaused" => false, "profileFields" => [], "displayNameSource" => "application",
            "brandAccent" => "", "signInMethods" => [],
            "applicationSessionPolicy" => "offer_remember_me", "socialSignIn" => ["providers" => []],
            "brandMode" => "shared", "brandPalette" => "default",
            "brandSupportUrl" => "", "brandPrivacyUrl" => "", "accountReturnUrl" => "", "accountReturnLabel" => "",
        ], $observed->serialise());
    }

    /**
     * Custd's realm-field rule: an omitted or null accent, method list, profile-field list or pause
     * keeps the stored value, and "" or [] clears it. So null is left out of the apply and an empty value is sent.
     */
    public function testOmitsUnsetRealmFieldsAndSendsEmptyValuesToClearThem(): void
    {
        $keeping = new DesiredState("isolated", "invite_only", audiences: []);
        $clearing = new DesiredState("isolated", "invite_only", true, [], [], brandAccent: "", signInMethods: []);

        self::assertSame(
            ["identityMode" => "isolated", "registrationPolicy" => "invite_only", "audiences" => []],
            $keeping->serialise(),
        );
        self::assertSame([
            "identityMode" => "isolated", "registrationPolicy" => "invite_only", "audiences" => [],
            "loginPaused" => true, "profileFields" => [], "brandAccent" => "", "signInMethods" => [],
        ], $clearing->serialise());
    }

    public function testSendsWithdrawalOnlyWhenAsked(): void
    {
        $read = DesiredState::fromPayload((object) [
            "identityMode" => "isolated",
            "registrationPolicy" => "invite_only",
            "loginPaused" => false,
            "audiences" => [],
            "profileFields" => [],
            "displayNameSource" => "hosting",
        ]);

        self::assertArrayNotHasKey("withdrawDisplayName", $read->serialise());

        $withdrawing = new DesiredState(
            identityMode: "isolated",
            registrationPolicy: "invite_only",
            loginPaused: false,
            audiences: [],
            profileFields: [],
            displayNameSource: "hosting",
            withdrawDisplayName: true,
        );

        $payload = $withdrawing->serialise();
        self::assertTrue($payload["withdrawDisplayName"]);
        self::assertSame("hosting", $payload["displayNameSource"]);
        self::assertArrayNotHasKey("displayName", $payload);
    }

    public function testRejectsAnUnknownDisplayNameSource(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage("displayNameSource must be application or hosting");

        new DesiredState(
            identityMode: "isolated",
            registrationPolicy: "invite_only",
            loginPaused: false,
            displayName: "Acme Portal",
            displayNameSource: Unchecked::string("marketing"),
        );
    }

    public function testRejectsAMissingIdempotencyKeyOnApply(): void
    {
        $calls = [];
        $client = $this->clientWithResponse([], $calls);

        try {
            $client->adminAuthProjects()->applyEnvironmentDesiredState(
                "project-1",
                "environment-1",
                new DesiredStateRequest(desiredState: $this->desiredState(), expectedRevision: 6),
                new RequestOptions(owningUserUuid: self::OWNING_USER),
            );
            self::fail("expected a missing idempotency key to be rejected");
        } catch (\InvalidArgumentException $error) {
            self::assertStringContainsString("idempotency key is required", $error->getMessage());
            self::assertSame([], $calls);
        }
    }

    private function desiredState(): DesiredState
    {
        return new DesiredState(
            identityMode: "isolated",
            registrationPolicy: "invite_only",
            loginPaused: false,
            audiences: [
                new AudienceBinding(
                    audience: "hosting-edge",
                    publicClient: true,
                    redirectUris: ["https://app.example.com/callback"],
                    postLogoutRedirectUris: ["https://app.example.com/logout"],
                    allowedOrigins: ["https://app.example.com"],
                ),
            ],
            profileFields: [
                new ProfileField(
                    key: "contact_email",
                    required: true,
                    visibleToApplication: true,
                    editableBy: "user",
                ),
            ],
        );
    }

    /**
     * @param array<string, mixed> $response
     * @param list<array<string, mixed>> $calls
     */
    private function clientWithResponse(array $response, array &$calls): CustdClient
    {
        return new CustdClient("http://localhost:8080", "admin-token", [
            "admin_http_client" => function (
                string $method,
                string $url,
                ?array $body,
                string $token,
                array $headers = [],
            ) use (&$calls, $response): array {
                $calls[] = compact("method", "url", "body", "token", "headers");

                return ["status" => 200, "body" => json_encode($response, flags: JSON_THROW_ON_ERROR)];
            },
        ]);
    }
}
