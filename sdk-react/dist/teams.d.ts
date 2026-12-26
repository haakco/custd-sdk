import { type AppEndpointOptions } from "./app-endpoint.js";
export type CustdOrganisationMembership = {
    organisationId: string;
    name: string;
    slug?: string;
    role: string;
    roles?: string[];
    permissions?: string[];
};
export type CustdTeamMember = {
    membershipId: string;
    subject: string;
    displayName?: string;
    email?: string;
    /** Never match a person by an address that is not verified. */
    emailVerified?: boolean;
    role: string;
    roles?: string[];
    permissions?: string[];
    joinedAt?: string;
};
/** A member's roles after a change. Custd returns no name or email with them. */
export type CustdMemberRolesResult = Pick<CustdTeamMember, "membershipId" | "role" | "roles" | "permissions">;
export type CustdTeamInvitation = {
    invitationId: string;
    email: string;
    role: string;
    roles?: string[];
    state: string;
    createdAt?: string;
    expiresAt?: string;
};
export type CustdTeamRoster = {
    organisationId: string;
    members: CustdTeamMember[];
    invitations?: CustdTeamInvitation[];
};
export type CustdInviteMemberInput = {
    email: string;
    role: string;
    roles?: string[];
};
export type CustdInviteMemberResult = {
    invitation: CustdTeamInvitation;
    inviteToken?: string;
    expiresAt?: string;
};
export type CustdRoleOption = {
    value: string;
    label: string;
};
export declare const CUSTD_DEFAULT_TEAM_ROLES: readonly CustdRoleOption[];
export declare const CUSTD_DEFAULT_ADMIN_ROLE = "administrator";
export type CustdOrgSwitcherProps = {
    /** Organisations available to the signed-in user. Omit to load via `loadOrganisations` or `endpoint`. */
    organisations?: CustdOrganisationMembership[];
    loadOrganisations?: () => Promise<CustdOrganisationMembership[]>;
    /** Server proxy endpoint returning `{ organisations }` or an organisation array. Defaults to `/api/custd/organisations`. */
    endpoint?: string;
    endpointOptions?: AppEndpointOptions;
    /** The organisation of the person's token. Omit to use the one the endpoint reports. */
    currentOrganisationId?: string;
    /**
     * Defaults to a new sign-in through `CustdSessionProvider`. A sign-in is for one organisation, so the person
     * chooses the organisation on Custd's page and comes back with a session for it.
     */
    onSwitch?: (organisationId: string) => void | Promise<void>;
    label?: string;
    emptyLabel?: string;
    className?: string;
};
export type CustdOrganisationList = {
    organisations: CustdOrganisationMembership[];
    /** The organisation of the signed-in person's token. */
    currentOrganisationId?: string;
};
export declare function createOrganisationsFetcher(endpoint?: string, options?: AppEndpointOptions): () => Promise<CustdOrganisationMembership[]>;
export declare function CustdOrgSwitcher({ organisations: providedOrgs, loadOrganisations, endpoint, endpointOptions, currentOrganisationId: providedOrganisationId, onSwitch, label, emptyLabel, className, }: CustdOrgSwitcherProps): import("react").JSX.Element;
export type CustdTeamHandlers = {
    loadRoster: () => Promise<CustdTeamRoster>;
    inviteMember: (input: CustdInviteMemberInput) => Promise<CustdInviteMemberResult>;
    updateMemberRole: (membershipId: string, role: string) => Promise<CustdMemberRolesResult>;
    removeMember: (membershipId: string) => Promise<void>;
    revokeInvitation: (invitationId: string) => Promise<void>;
};
export declare function createTeamHandlers(baseEndpoint?: string, options?: AppEndpointOptions): CustdTeamHandlers;
export type CustdTeamManagerProps = {
    /** Preloaded members; omit to load from `loadRoster` or `endpoint`. */
    members?: CustdTeamMember[];
    invitations?: CustdTeamInvitation[];
    loadRoster?: () => Promise<CustdTeamRoster>;
    /** Server proxy base path (`/members`, `/invitations`). Defaults to `/api/custd/team`. */
    endpoint?: string;
    endpointOptions?: AppEndpointOptions;
    availableRoles?: readonly CustdRoleOption[];
    /** Roles the signed-in caller is permitted to grant. Prevents privilege escalation in the UI. */
    assignableRoles?: readonly string[];
    adminRole?: string;
    currentSubject?: string;
    onInvite?: (input: CustdInviteMemberInput) => Promise<CustdInviteMemberResult | CustdTeamInvitation | undefined> | Promise<void>;
    onChangeRole?: (membershipId: string, role: string) => Promise<CustdMemberRolesResult | undefined> | Promise<void>;
    onRemoveMember?: (membershipId: string) => Promise<void>;
    onRevokeInvitation?: (invitationId: string) => Promise<void>;
    title?: string;
    className?: string;
};
export declare function CustdTeamManager({ members: providedMembers, invitations: providedInvitations, loadRoster, endpoint, endpointOptions, availableRoles, assignableRoles, adminRole, currentSubject, onInvite, onChangeRole, onRemoveMember, onRevokeInvitation, title, className, }: CustdTeamManagerProps): import("react").JSX.Element;
