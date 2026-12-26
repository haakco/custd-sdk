<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\OrgInvitationCreated;
use HaakCo\Custd\Admin\App\OrgInvitationCreateRequest;
use HaakCo\Custd\Admin\App\OrgMemberListResponse;
use HaakCo\Custd\Admin\App\OrgMemberRolesResponse;
use HaakCo\Custd\Admin\App\OrgMemberRolesUpdateRequest;
use HaakCo\Custd\Admin\App\PrincipalOrganisationsResponse;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

final readonly class AppTeamsClient
{
    public function __construct(
        private AdminAppClient $apps,
        private string $environmentId = '',
    ) {
    }

    public function listMembers(string $organisationId): OrgMemberListResponse
    {
        return $this->apps->listEnvironmentOrgMembers($this->requireEnv('teams.listMembers'), $organisationId);
    }

    public function createInvitation(string $organisationId, OrgInvitationCreateRequest $request): OrgInvitationCreated
    {
        return $this->apps->createEnvironmentOrgInvitation(
            $this->requireEnv('teams.createInvitation'),
            $organisationId,
            $request,
        );
    }

    /** $actorSubject is the signed-in person acting: Custd refuses a server that names nobody. */
    public function revokeInvitation(string $organisationId, string $invitationId, string $actorSubject): void
    {
        $this->apps->revokeEnvironmentOrgInvitation(
            $this->requireEnv('teams.revokeInvitation'),
            $organisationId,
            $invitationId,
            $actorSubject,
        );
    }

    public function updateMemberRoles(
        string $organisationId,
        string $membershipId,
        OrgMemberRolesUpdateRequest $request = new OrgMemberRolesUpdateRequest(),
    ): OrgMemberRolesResponse {
        return $this->apps->updateEnvironmentOrgMemberRoles(
            $this->requireEnv('teams.updateMemberRoles'),
            $organisationId,
            $membershipId,
            $request,
        );
    }

    /** $actorSubject is the signed-in person acting: Custd refuses a server that names nobody. */
    public function removeMember(string $organisationId, string $membershipId, string $actorSubject): void
    {
        $this->apps->removeEnvironmentOrgMember(
            $this->requireEnv('teams.removeMember'),
            $organisationId,
            $membershipId,
            $actorSubject,
        );
    }

    public function listPrincipalOrganisations(string $subject): PrincipalOrganisationsResponse
    {
        return $this->apps->listEnvironmentPrincipalOrganisations(
            $this->requireEnv('teams.listPrincipalOrganisations'),
            $subject,
        );
    }

    private function requireEnv(string $operation): string
    {
        $envId = trim($this->environmentId);
        if ($envId === '') {
            throw new \InvalidArgumentException("custd: environmentId is required for {$operation}");
        }

        return $envId;
    }
}
