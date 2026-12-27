import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { type AppEndpointOptions, fetchAppJson, formatComponentError, usePopoverDismissal } from "./app-endpoint.js";
import { useOptionalCustdSession } from "./session.js";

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

export const CUSTD_DEFAULT_TEAM_ROLES: readonly CustdRoleOption[] = [
  { value: "member", label: "Member" },
  { value: "administrator", label: "Administrator" },
];

export const CUSTD_DEFAULT_ADMIN_ROLE = "administrator";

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
   * Defaults to a new sign-in through `CustdSessionProvider`, passing `organisationId` as a hint so Custd can switch
   * straight to that organisation when the session is active.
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

async function fetchOrganisations(endpoint: string, options?: AppEndpointOptions): Promise<CustdOrganisationList> {
  const data = await fetchAppJson<CustdOrganisationMembership[] | CustdOrganisationList>(
    endpoint,
    { method: "GET" },
    options,
  );
  return Array.isArray(data) ? { organisations: data } : data;
}

export function createOrganisationsFetcher(
  endpoint = "/api/custd/organisations",
  options?: AppEndpointOptions,
): () => Promise<CustdOrganisationMembership[]> {
  return async () => (await fetchOrganisations(endpoint, options)).organisations;
}

export function CustdOrgSwitcher({
  organisations: providedOrgs,
  loadOrganisations,
  endpoint = "/api/custd/organisations",
  endpointOptions,
  currentOrganisationId: providedOrganisationId,
  onSwitch,
  label = "Active organisation",
  emptyLabel = "No organisations available.",
  className,
}: CustdOrgSwitcherProps) {
  const session = useOptionalCustdSession();
  const [loaded, setLoaded] = useState<CustdOrganisationList>({ organisations: [] });
  const [loading, setLoading] = useState<boolean>(providedOrgs === undefined);
  const [switching, setSwitching] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<boolean>(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);

  const labelId = useId();
  const listId = useId();
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const close = useCallback(() => setOpen(false), []);
  const { root, trigger } = usePopoverDismissal(open, close);

  const fetcher = useMemo(
    () => async (): Promise<CustdOrganisationList> =>
      loadOrganisations ? { organisations: await loadOrganisations() } : fetchOrganisations(endpoint, endpointOptions),
    [loadOrganisations, endpoint, endpointOptions],
  );

  const refresh = useCallback(async () => {
    if (providedOrgs !== undefined) return;
    setLoading(true);
    setError(null);
    try {
      setLoaded(await fetcher());
    } catch (err) {
      setError(formatComponentError(err, "Unable to load organisations."));
    } finally {
      setLoading(false);
    }
  }, [providedOrgs, fetcher]);

  useEffect(() => {
    if (providedOrgs !== undefined) {
      setLoading(false);
      return;
    }
    void refresh();
  }, [providedOrgs, refresh]);

  const items = providedOrgs ?? loaded.organisations;
  const currentOrganisationId = providedOrganisationId ?? loaded.currentOrganisationId ?? "";
  const signsInAgain = onSwitch === undefined;
  const activeIndex = Math.max(
    0,
    items.findIndex((org) => org.organisationId === currentOrganisationId),
  );
  const activeOrg = items.find((org) => org.organisationId === currentOrganisationId);

  useEffect(() => {
    if (!open || items.length === 0) return;
    const nextIndex = Math.min(Math.max(focusedIndex, 0), items.length - 1);
    optionRefs.current[nextIndex]?.focus();
  }, [open, focusedIndex, items.length]);

  function openMenu(initialIndex: number) {
    setFocusedIndex(initialIndex);
    setOpen(true);
  }

  async function selectOrganisation(organisationId: string) {
    close();
    trigger.current?.focus();
    if (organisationId === currentOrganisationId) return;
    setSwitching(true);
    setError(null);
    try {
      if (onSwitch) await onSwitch(organisationId);
      else if (session) await session.signIn({ organisationId });
      else throw new Error("Sign in again to switch organisation.");
    } catch (err) {
      setError(formatComponentError(err, "Unable to switch organisation."));
    } finally {
      setSwitching(false);
    }
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (items.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openMenu(activeIndex);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openMenu(items.length - 1);
    }
  }

  function onOptionKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (items.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setFocusedIndex((index + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setFocusedIndex((index - 1 + items.length) % items.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setFocusedIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setFocusedIndex(items.length - 1);
    }
  }

  return (
    <div ref={root} className={className} data-custd-org-switcher="" aria-busy={loading || switching || undefined}>
      <span id={labelId} data-custd-field-label="">
        {label}
      </span>
      <button
        ref={trigger}
        type="button"
        data-custd-org-trigger=""
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={loading || switching}
        onClick={() => (open ? close() : openMenu(activeIndex))}
        onKeyDown={onTriggerKeyDown}
      >
        <span data-custd-org-name="">
          {loading ? "Loading organisations…" : (activeOrg?.name ?? currentOrganisationId)}
        </span>
        {activeOrg && <span data-custd-badge="">{activeOrg.role}</span>}
      </button>

      {error && (
        <p role="alert" data-custd-alert="error">
          {error}
        </p>
      )}

      {open && signsInAgain && items.length > 1 && (
        <p data-custd-muted="">To switch, sign in again and choose the organisation.</p>
      )}

      <div id={listId} role="listbox" aria-labelledby={labelId} data-custd-org-list="" hidden={!open}>
        {items.length === 0 ? (
          <p data-custd-empty="">{emptyLabel}</p>
        ) : (
          items.map((org, index) => {
            const selected = org.organisationId === currentOrganisationId;
            return (
              <button
                key={org.organisationId}
                ref={(node) => {
                  optionRefs.current[index] = node;
                }}
                type="button"
                role="option"
                aria-selected={selected}
                data-custd-org-option=""
                data-selected={selected ? "true" : undefined}
                onClick={() => void selectOrganisation(org.organisationId)}
                onKeyDown={(event) => onOptionKeyDown(event, index)}
              >
                <span data-custd-org-option-name="">{org.name}</span>
                <span data-custd-badge="">{org.role}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export type CustdTeamHandlers = {
  loadRoster: () => Promise<CustdTeamRoster>;
  inviteMember: (input: CustdInviteMemberInput) => Promise<CustdInviteMemberResult>;
  updateMemberRole: (membershipId: string, role: string) => Promise<CustdMemberRolesResult>;
  removeMember: (membershipId: string) => Promise<void>;
  revokeInvitation: (invitationId: string) => Promise<void>;
};

export function createTeamHandlers(baseEndpoint = "/api/custd/team", options?: AppEndpointOptions): CustdTeamHandlers {
  const base = baseEndpoint.replace(/\/$/, "");
  return {
    loadRoster: () => fetchAppJson<CustdTeamRoster>(`${base}/members`, { method: "GET" }, options),
    inviteMember: (input) =>
      fetchAppJson<CustdInviteMemberResult>(
        `${base}/invitations`,
        { method: "POST", body: JSON.stringify(input) },
        options,
      ),
    updateMemberRole: (membershipId, role) =>
      fetchAppJson<CustdMemberRolesResult>(
        `${base}/members/${encodeURIComponent(membershipId)}/roles`,
        { method: "PUT", body: JSON.stringify({ role, roles: [role] }) },
        options,
      ),
    removeMember: (membershipId) =>
      fetchAppJson<void>(`${base}/members/${encodeURIComponent(membershipId)}`, { method: "DELETE" }, options),
    revokeInvitation: (invitationId) =>
      fetchAppJson<void>(`${base}/invitations/${encodeURIComponent(invitationId)}`, { method: "DELETE" }, options),
  };
}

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
  onInvite?: (
    input: CustdInviteMemberInput,
  ) => Promise<CustdInviteMemberResult | CustdTeamInvitation | undefined> | Promise<void>;
  onChangeRole?: (membershipId: string, role: string) => Promise<CustdMemberRolesResult | undefined> | Promise<void>;
  onRemoveMember?: (membershipId: string) => Promise<void>;
  onRevokeInvitation?: (invitationId: string) => Promise<void>;
  title?: string;
  className?: string;
};

function isAdminMember(member: CustdTeamMember, adminRole: string): boolean {
  return member.role === adminRole || Boolean(member.roles?.includes(adminRole));
}

function memberLabel(member: CustdTeamMember): string {
  return member.displayName ?? member.email ?? member.subject;
}

export function CustdTeamManager({
  members: providedMembers,
  invitations: providedInvitations,
  loadRoster,
  endpoint = "/api/custd/team",
  endpointOptions,
  availableRoles = CUSTD_DEFAULT_TEAM_ROLES,
  assignableRoles,
  adminRole = CUSTD_DEFAULT_ADMIN_ROLE,
  currentSubject,
  onInvite,
  onChangeRole,
  onRemoveMember,
  onRevokeInvitation,
  title = "Team & access",
  className,
}: CustdTeamManagerProps) {
  const defaultHandlers = useMemo(() => createTeamHandlers(endpoint, endpointOptions), [endpoint, endpointOptions]);
  const [members, setMembers] = useState<CustdTeamMember[]>(providedMembers ?? []);
  const [invitations, setInvitations] = useState<CustdTeamInvitation[]>(providedInvitations ?? []);
  const [loading, setLoading] = useState<boolean>(providedMembers === undefined);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState<string>("");

  const allowedRoleOptions = useMemo(() => {
    if (!assignableRoles) return [...availableRoles];
    const allowed = new Set(assignableRoles);
    return availableRoles.filter((role) => allowed.has(role.value));
  }, [availableRoles, assignableRoles]);

  const [inviteRole, setInviteRole] = useState<string>(allowedRoleOptions[0]?.value ?? "");

  useEffect(() => {
    if (!allowedRoleOptions.some((option) => option.value === inviteRole)) {
      setInviteRole(allowedRoleOptions[0]?.value ?? "");
    }
  }, [allowedRoleOptions, inviteRole]);

  useEffect(() => {
    if (providedMembers !== undefined) {
      setMembers(providedMembers);
      setLoading(false);
    }
  }, [providedMembers]);

  useEffect(() => {
    if (providedInvitations !== undefined) {
      setInvitations(providedInvitations);
    }
  }, [providedInvitations]);

  const refresh = useCallback(async () => {
    if (providedMembers !== undefined && !loadRoster) return;
    setLoading(true);
    setError(null);
    try {
      const roster = await (loadRoster ?? defaultHandlers.loadRoster)();
      setMembers(roster.members);
      setInvitations(roster.invitations ?? []);
    } catch (err) {
      setError(formatComponentError(err, "Unable to load team members."));
    } finally {
      setLoading(false);
    }
  }, [providedMembers, loadRoster, defaultHandlers]);

  useEffect(() => {
    if (providedMembers !== undefined) return;
    void refresh();
  }, [providedMembers, refresh]);

  const adminCount = useMemo(
    () => members.filter((member) => isAdminMember(member, adminRole)).length,
    [members, adminRole],
  );

  // Preloaded invitations have no server path of their own, so they need a handler.
  const canRevoke = onRevokeInvitation !== undefined || providedInvitations === undefined;

  const inviteEmailId = useId();
  const inviteRoleId = useId();
  const lastAdminNoteId = useId();
  const allowedRoleSet = useMemo(() => new Set(allowedRoleOptions.map((option) => option.value)), [allowedRoleOptions]);

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = inviteEmail.trim();
    if (!email || !inviteRole || !allowedRoleSet.has(inviteRole)) return;
    setBusyKey("invite");
    setError(null);
    setStatus(null);
    try {
      const result = await (onInvite ?? defaultHandlers.inviteMember)({
        email,
        role: inviteRole,
        roles: [inviteRole],
      });
      const created =
        result && "invitation" in result
          ? result.invitation
          : (result ?? {
              invitationId: `pending-${email}`,
              email,
              role: inviteRole,
              roles: [inviteRole],
              state: "pending",
            });
      setInvitations((prev) => [created, ...prev.filter((item) => item.invitationId !== created.invitationId)]);
      setInviteEmail("");
      setStatus(`Invitation sent to ${email} as ${inviteRole}.`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to send invitation."));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRoleChange(member: CustdTeamMember, nextRole: string) {
    if (nextRole === member.role || !allowedRoleSet.has(nextRole)) return;
    if (isAdminMember(member, adminRole) && adminCount <= 1 && nextRole !== adminRole) return;
    setBusyKey(`role:${member.membershipId}`);
    setError(null);
    setStatus(null);
    try {
      const updated = await (onChangeRole ?? defaultHandlers.updateMemberRole)(member.membershipId, nextRole);
      setMembers((prev) =>
        prev.map((item) =>
          item.membershipId === member.membershipId ? { ...item, role: nextRole, roles: [nextRole], ...updated } : item,
        ),
      );
      setStatus(`Updated ${memberLabel(member)} to ${nextRole}.`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to update member role."));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemove(member: CustdTeamMember) {
    if (isAdminMember(member, adminRole) && adminCount <= 1) return;
    setBusyKey(`remove:${member.membershipId}`);
    setError(null);
    setStatus(null);
    try {
      await (onRemoveMember ?? defaultHandlers.removeMember)(member.membershipId);
      setMembers((prev) => prev.filter((item) => item.membershipId !== member.membershipId));
      setStatus(`Removed ${memberLabel(member)} from the organisation.`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to remove member."));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRevoke(invitation: CustdTeamInvitation) {
    setBusyKey(`revoke:${invitation.invitationId}`);
    setError(null);
    setStatus(null);
    try {
      await (onRevokeInvitation ?? defaultHandlers.revokeInvitation)(invitation.invitationId);
      setInvitations((prev) => prev.filter((item) => item.invitationId !== invitation.invitationId));
      setStatus(`Withdrew the invitation to ${invitation.email}.`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to withdraw invitation."));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className={className} data-custd-panel="" data-custd-team-manager="" aria-busy={loading || undefined}>
      <header data-custd-header="">
        <h2>{title}</h2>
      </header>

      {error && (
        <p role="alert" data-custd-alert="error">
          {error}
        </p>
      )}
      {status && (
        <p role="status" data-custd-alert="status">
          {status}
        </p>
      )}

      {allowedRoleOptions.length > 0 ? (
        <form data-custd-form="inline" onSubmit={(event) => void handleInvite(event)} aria-label="Invite colleague">
          <div data-custd-field="">
            <label htmlFor={inviteEmailId}>Colleague email</label>
            <input
              id={inviteEmailId}
              type="email"
              required
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="colleague@organisation.example"
            />
          </div>
          <div data-custd-field="">
            <label htmlFor={inviteRoleId}>Role</label>
            <select id={inviteRoleId} value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}>
              {allowedRoleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" data-custd-button="primary" disabled={busyKey === "invite"}>
            {busyKey === "invite" ? "Sending…" : "Send invite"}
          </button>
        </form>
      ) : (
        <p data-custd-muted="">Your current role does not allow inviting members.</p>
      )}

      {adminCount === 1 && (
        <p id={lastAdminNoteId} data-custd-muted="">
          The last administrator cannot be demoted or removed until another administrator is assigned.
        </p>
      )}

      {loading ? (
        <p role="status" data-custd-loading="">
          Loading team members…
        </p>
      ) : members.length === 0 ? (
        <p data-custd-empty="">No team members yet.</p>
      ) : (
        <ul data-custd-list="">
          {members.map((member) => {
            const label = memberLabel(member);
            const lastAdmin = isAdminMember(member, adminRole) && adminCount <= 1;
            const canEditThisMember = allowedRoleSet.has(member.role) && allowedRoleOptions.length > 0;
            const roleDisabled = lastAdmin || !canEditThisMember || busyKey !== null;
            const removeDisabled = lastAdmin || !canEditThisMember || busyKey !== null;
            const roleSelectId = `role-${member.membershipId}`;
            const roleOptions = allowedRoleOptions.some((option) => option.value === member.role)
              ? allowedRoleOptions
              : [{ value: member.role, label: member.role }, ...allowedRoleOptions];

            return (
              <li key={member.membershipId} data-custd-list-item="">
                <div data-custd-item-main="">
                  <strong>
                    {label}
                    {currentSubject === member.subject ? " (you)" : ""}
                  </strong>
                  {member.email && member.displayName && <span data-custd-muted="">{member.email}</span>}
                  {member.email && member.emailVerified === false && <span data-custd-badge="muted">Not verified</span>}
                </div>
                <div data-custd-item-actions="">
                  <label htmlFor={roleSelectId} data-custd-sr-only="">
                    Role for {label}
                  </label>
                  <select
                    id={roleSelectId}
                    aria-label={`Role for ${label}`}
                    aria-describedby={lastAdmin ? lastAdminNoteId : undefined}
                    value={member.role}
                    disabled={roleDisabled}
                    onChange={(event) => void handleRoleChange(member, event.target.value)}
                  >
                    {roleOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    data-custd-button="danger"
                    aria-label={`Remove ${label}`}
                    aria-describedby={lastAdmin ? lastAdminNoteId : undefined}
                    disabled={removeDisabled}
                    onClick={() => void handleRemove(member)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {invitations.length > 0 && (
        <div data-custd-subsection="">
          <h3>Pending invitations</h3>
          <ul data-custd-list="">
            {invitations.map((invitation) => (
              <li key={invitation.invitationId} data-custd-list-item="">
                <div data-custd-item-main="">
                  <strong>{invitation.email}</strong>
                  <span data-custd-badge="">{invitation.role}</span>
                </div>
                <div data-custd-item-actions="">
                  <span data-custd-muted="">{invitation.state}</span>
                  {canRevoke && (
                    <button
                      type="button"
                      data-custd-button="danger"
                      aria-label={`Withdraw invitation to ${invitation.email}`}
                      disabled={!allowedRoleSet.has(invitation.role) || busyKey !== null}
                      onClick={() => void handleRevoke(invitation)}
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
