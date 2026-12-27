import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { fetchAppJson, formatComponentError, usePopoverDismissal } from "./app-endpoint.js";
import { useOptionalCustdSession } from "./session.js";
export const CUSTD_DEFAULT_TEAM_ROLES = [
    { value: "member", label: "Member" },
    { value: "administrator", label: "Administrator" },
];
export const CUSTD_DEFAULT_ADMIN_ROLE = "administrator";
async function fetchOrganisations(endpoint, options) {
    const data = await fetchAppJson(endpoint, { method: "GET" }, options);
    return Array.isArray(data) ? { organisations: data } : data;
}
export function createOrganisationsFetcher(endpoint = "/api/custd/organisations", options) {
    return async () => (await fetchOrganisations(endpoint, options)).organisations;
}
export function CustdOrgSwitcher({ organisations: providedOrgs, loadOrganisations, endpoint = "/api/custd/organisations", endpointOptions, currentOrganisationId: providedOrganisationId, onSwitch, label = "Active organisation", emptyLabel = "No organisations available.", className, }) {
    const session = useOptionalCustdSession();
    const [loaded, setLoaded] = useState({ organisations: [] });
    const [loading, setLoading] = useState(providedOrgs === undefined);
    const [switching, setSwitching] = useState(false);
    const [error, setError] = useState(null);
    const [open, setOpen] = useState(false);
    const [focusedIndex, setFocusedIndex] = useState(0);
    const labelId = useId();
    const listId = useId();
    const optionRefs = useRef([]);
    const close = useCallback(() => setOpen(false), []);
    const { root, trigger } = usePopoverDismissal(open, close);
    const fetcher = useMemo(() => async () => loadOrganisations ? { organisations: await loadOrganisations() } : fetchOrganisations(endpoint, endpointOptions), [loadOrganisations, endpoint, endpointOptions]);
    const refresh = useCallback(async () => {
        if (providedOrgs !== undefined)
            return;
        setLoading(true);
        setError(null);
        try {
            setLoaded(await fetcher());
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to load organisations."));
        }
        finally {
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
    const activeIndex = Math.max(0, items.findIndex((org) => org.organisationId === currentOrganisationId));
    const activeOrg = items.find((org) => org.organisationId === currentOrganisationId);
    useEffect(() => {
        if (!open || items.length === 0)
            return;
        const nextIndex = Math.min(Math.max(focusedIndex, 0), items.length - 1);
        optionRefs.current[nextIndex]?.focus();
    }, [open, focusedIndex, items.length]);
    function openMenu(initialIndex) {
        setFocusedIndex(initialIndex);
        setOpen(true);
    }
    async function selectOrganisation(organisationId) {
        close();
        trigger.current?.focus();
        if (organisationId === currentOrganisationId)
            return;
        setSwitching(true);
        setError(null);
        try {
            if (onSwitch)
                await onSwitch(organisationId);
            else if (session)
                await session.signIn({ organisationId });
            else
                throw new Error("Sign in again to switch organisation.");
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to switch organisation."));
        }
        finally {
            setSwitching(false);
        }
    }
    function onTriggerKeyDown(event) {
        if (items.length === 0)
            return;
        if (event.key === "ArrowDown") {
            event.preventDefault();
            openMenu(activeIndex);
        }
        else if (event.key === "ArrowUp") {
            event.preventDefault();
            openMenu(items.length - 1);
        }
    }
    function onOptionKeyDown(event, index) {
        if (items.length === 0)
            return;
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setFocusedIndex((index + 1) % items.length);
        }
        else if (event.key === "ArrowUp") {
            event.preventDefault();
            setFocusedIndex((index - 1 + items.length) % items.length);
        }
        else if (event.key === "Home") {
            event.preventDefault();
            setFocusedIndex(0);
        }
        else if (event.key === "End") {
            event.preventDefault();
            setFocusedIndex(items.length - 1);
        }
    }
    return (_jsxs("div", { ref: root, className: className, "data-custd-org-switcher": "", "aria-busy": loading || switching || undefined, children: [_jsx("span", { id: labelId, "data-custd-field-label": "", children: label }), _jsxs("button", { ref: trigger, type: "button", "data-custd-org-trigger": "", "aria-labelledby": labelId, "aria-haspopup": "listbox", "aria-expanded": open, "aria-controls": listId, disabled: loading || switching, onClick: () => (open ? close() : openMenu(activeIndex)), onKeyDown: onTriggerKeyDown, children: [_jsx("span", { "data-custd-org-name": "", children: loading ? "Loading organisations…" : (activeOrg?.name ?? currentOrganisationId) }), activeOrg && _jsx("span", { "data-custd-badge": "", children: activeOrg.role })] }), error && (_jsx("p", { role: "alert", "data-custd-alert": "error", children: error })), open && signsInAgain && items.length > 1 && (_jsx("p", { "data-custd-muted": "", children: "To switch, sign in again and choose the organisation." })), _jsx("div", { id: listId, role: "listbox", "aria-labelledby": labelId, "data-custd-org-list": "", hidden: !open, children: items.length === 0 ? (_jsx("p", { "data-custd-empty": "", children: emptyLabel })) : (items.map((org, index) => {
                    const selected = org.organisationId === currentOrganisationId;
                    return (_jsxs("button", { ref: (node) => {
                            optionRefs.current[index] = node;
                        }, type: "button", role: "option", "aria-selected": selected, "data-custd-org-option": "", "data-selected": selected ? "true" : undefined, onClick: () => void selectOrganisation(org.organisationId), onKeyDown: (event) => onOptionKeyDown(event, index), children: [_jsx("span", { "data-custd-org-option-name": "", children: org.name }), _jsx("span", { "data-custd-badge": "", children: org.role })] }, org.organisationId));
                })) })] }));
}
export function createTeamHandlers(baseEndpoint = "/api/custd/team", options) {
    const base = baseEndpoint.replace(/\/$/, "");
    return {
        loadRoster: () => fetchAppJson(`${base}/members`, { method: "GET" }, options),
        inviteMember: (input) => fetchAppJson(`${base}/invitations`, { method: "POST", body: JSON.stringify(input) }, options),
        updateMemberRole: (membershipId, role) => fetchAppJson(`${base}/members/${encodeURIComponent(membershipId)}/roles`, { method: "PUT", body: JSON.stringify({ role, roles: [role] }) }, options),
        removeMember: (membershipId) => fetchAppJson(`${base}/members/${encodeURIComponent(membershipId)}`, { method: "DELETE" }, options),
        revokeInvitation: (invitationId) => fetchAppJson(`${base}/invitations/${encodeURIComponent(invitationId)}`, { method: "DELETE" }, options),
    };
}
function isAdminMember(member, adminRole) {
    return member.role === adminRole || Boolean(member.roles?.includes(adminRole));
}
function memberLabel(member) {
    return member.displayName ?? member.email ?? member.subject;
}
export function CustdTeamManager({ members: providedMembers, invitations: providedInvitations, loadRoster, endpoint = "/api/custd/team", endpointOptions, availableRoles = CUSTD_DEFAULT_TEAM_ROLES, assignableRoles, adminRole = CUSTD_DEFAULT_ADMIN_ROLE, currentSubject, onInvite, onChangeRole, onRemoveMember, onRevokeInvitation, title = "Team & access", className, }) {
    const defaultHandlers = useMemo(() => createTeamHandlers(endpoint, endpointOptions), [endpoint, endpointOptions]);
    const [members, setMembers] = useState(providedMembers ?? []);
    const [invitations, setInvitations] = useState(providedInvitations ?? []);
    const [loading, setLoading] = useState(providedMembers === undefined);
    const [busyKey, setBusyKey] = useState(null);
    const [error, setError] = useState(null);
    const [status, setStatus] = useState(null);
    const [inviteEmail, setInviteEmail] = useState("");
    const allowedRoleOptions = useMemo(() => {
        if (!assignableRoles)
            return [...availableRoles];
        const allowed = new Set(assignableRoles);
        return availableRoles.filter((role) => allowed.has(role.value));
    }, [availableRoles, assignableRoles]);
    const [inviteRole, setInviteRole] = useState(allowedRoleOptions[0]?.value ?? "");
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
        if (providedMembers !== undefined && !loadRoster)
            return;
        setLoading(true);
        setError(null);
        try {
            const roster = await (loadRoster ?? defaultHandlers.loadRoster)();
            setMembers(roster.members);
            setInvitations(roster.invitations ?? []);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to load team members."));
        }
        finally {
            setLoading(false);
        }
    }, [providedMembers, loadRoster, defaultHandlers]);
    useEffect(() => {
        if (providedMembers !== undefined)
            return;
        void refresh();
    }, [providedMembers, refresh]);
    const adminCount = useMemo(() => members.filter((member) => isAdminMember(member, adminRole)).length, [members, adminRole]);
    // Preloaded invitations have no server path of their own, so they need a handler.
    const canRevoke = onRevokeInvitation !== undefined || providedInvitations === undefined;
    const inviteEmailId = useId();
    const inviteRoleId = useId();
    const lastAdminNoteId = useId();
    const allowedRoleSet = useMemo(() => new Set(allowedRoleOptions.map((option) => option.value)), [allowedRoleOptions]);
    async function handleInvite(event) {
        event.preventDefault();
        const email = inviteEmail.trim();
        if (!email || !inviteRole || !allowedRoleSet.has(inviteRole))
            return;
        setBusyKey("invite");
        setError(null);
        setStatus(null);
        try {
            const result = await (onInvite ?? defaultHandlers.inviteMember)({
                email,
                role: inviteRole,
                roles: [inviteRole],
            });
            const created = result && "invitation" in result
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
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to send invitation."));
        }
        finally {
            setBusyKey(null);
        }
    }
    async function handleRoleChange(member, nextRole) {
        if (nextRole === member.role || !allowedRoleSet.has(nextRole))
            return;
        if (isAdminMember(member, adminRole) && adminCount <= 1 && nextRole !== adminRole)
            return;
        setBusyKey(`role:${member.membershipId}`);
        setError(null);
        setStatus(null);
        try {
            const updated = await (onChangeRole ?? defaultHandlers.updateMemberRole)(member.membershipId, nextRole);
            setMembers((prev) => prev.map((item) => item.membershipId === member.membershipId ? { ...item, role: nextRole, roles: [nextRole], ...updated } : item));
            setStatus(`Updated ${memberLabel(member)} to ${nextRole}.`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to update member role."));
        }
        finally {
            setBusyKey(null);
        }
    }
    async function handleRemove(member) {
        if (isAdminMember(member, adminRole) && adminCount <= 1)
            return;
        setBusyKey(`remove:${member.membershipId}`);
        setError(null);
        setStatus(null);
        try {
            await (onRemoveMember ?? defaultHandlers.removeMember)(member.membershipId);
            setMembers((prev) => prev.filter((item) => item.membershipId !== member.membershipId));
            setStatus(`Removed ${memberLabel(member)} from the organisation.`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to remove member."));
        }
        finally {
            setBusyKey(null);
        }
    }
    async function handleRevoke(invitation) {
        setBusyKey(`revoke:${invitation.invitationId}`);
        setError(null);
        setStatus(null);
        try {
            await (onRevokeInvitation ?? defaultHandlers.revokeInvitation)(invitation.invitationId);
            setInvitations((prev) => prev.filter((item) => item.invitationId !== invitation.invitationId));
            setStatus(`Withdrew the invitation to ${invitation.email}.`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to withdraw invitation."));
        }
        finally {
            setBusyKey(null);
        }
    }
    return (_jsxs("section", { className: className, "data-custd-panel": "", "data-custd-team-manager": "", "aria-busy": loading || undefined, children: [_jsx("header", { "data-custd-header": "", children: _jsx("h2", { children: title }) }), error && (_jsx("p", { role: "alert", "data-custd-alert": "error", children: error })), status && (_jsx("p", { role: "status", "data-custd-alert": "status", children: status })), allowedRoleOptions.length > 0 ? (_jsxs("form", { "data-custd-form": "inline", onSubmit: (event) => void handleInvite(event), "aria-label": "Invite colleague", children: [_jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: inviteEmailId, children: "Colleague email" }), _jsx("input", { id: inviteEmailId, type: "email", required: true, value: inviteEmail, onChange: (event) => setInviteEmail(event.target.value), placeholder: "colleague@organisation.example" })] }), _jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: inviteRoleId, children: "Role" }), _jsx("select", { id: inviteRoleId, value: inviteRole, onChange: (event) => setInviteRole(event.target.value), children: allowedRoleOptions.map((option) => (_jsx("option", { value: option.value, children: option.label }, option.value))) })] }), _jsx("button", { type: "submit", "data-custd-button": "primary", disabled: busyKey === "invite", children: busyKey === "invite" ? "Sending…" : "Send invite" })] })) : (_jsx("p", { "data-custd-muted": "", children: "Your current role does not allow inviting members." })), adminCount === 1 && (_jsx("p", { id: lastAdminNoteId, "data-custd-muted": "", children: "The last administrator cannot be demoted or removed until another administrator is assigned." })), loading ? (_jsx("p", { role: "status", "data-custd-loading": "", children: "Loading team members\u2026" })) : members.length === 0 ? (_jsx("p", { "data-custd-empty": "", children: "No team members yet." })) : (_jsx("ul", { "data-custd-list": "", children: members.map((member) => {
                    const label = memberLabel(member);
                    const lastAdmin = isAdminMember(member, adminRole) && adminCount <= 1;
                    const canEditThisMember = allowedRoleSet.has(member.role) && allowedRoleOptions.length > 0;
                    const roleDisabled = lastAdmin || !canEditThisMember || busyKey !== null;
                    const removeDisabled = lastAdmin || !canEditThisMember || busyKey !== null;
                    const roleSelectId = `role-${member.membershipId}`;
                    const roleOptions = allowedRoleOptions.some((option) => option.value === member.role)
                        ? allowedRoleOptions
                        : [{ value: member.role, label: member.role }, ...allowedRoleOptions];
                    return (_jsxs("li", { "data-custd-list-item": "", children: [_jsxs("div", { "data-custd-item-main": "", children: [_jsxs("strong", { children: [label, currentSubject === member.subject ? " (you)" : ""] }), member.email && member.displayName && _jsx("span", { "data-custd-muted": "", children: member.email }), member.email && member.emailVerified === false && _jsx("span", { "data-custd-badge": "muted", children: "Not verified" })] }), _jsxs("div", { "data-custd-item-actions": "", children: [_jsxs("label", { htmlFor: roleSelectId, "data-custd-sr-only": "", children: ["Role for ", label] }), _jsx("select", { id: roleSelectId, "aria-label": `Role for ${label}`, "aria-describedby": lastAdmin ? lastAdminNoteId : undefined, value: member.role, disabled: roleDisabled, onChange: (event) => void handleRoleChange(member, event.target.value), children: roleOptions.map((option) => (_jsx("option", { value: option.value, children: option.label }, option.value))) }), _jsx("button", { type: "button", "data-custd-button": "danger", "aria-label": `Remove ${label}`, "aria-describedby": lastAdmin ? lastAdminNoteId : undefined, disabled: removeDisabled, onClick: () => void handleRemove(member), children: "Remove" })] })] }, member.membershipId));
                }) })), invitations.length > 0 && (_jsxs("div", { "data-custd-subsection": "", children: [_jsx("h3", { children: "Pending invitations" }), _jsx("ul", { "data-custd-list": "", children: invitations.map((invitation) => (_jsxs("li", { "data-custd-list-item": "", children: [_jsxs("div", { "data-custd-item-main": "", children: [_jsx("strong", { children: invitation.email }), _jsx("span", { "data-custd-badge": "", children: invitation.role })] }), _jsxs("div", { "data-custd-item-actions": "", children: [_jsx("span", { "data-custd-muted": "", children: invitation.state }), canRevoke && (_jsx("button", { type: "button", "data-custd-button": "danger", "aria-label": `Withdraw invitation to ${invitation.email}`, disabled: !allowedRoleSet.has(invitation.role) || busyKey !== null, onClick: () => void handleRevoke(invitation), children: "Withdraw" }))] })] }, invitation.invitationId))) })] }))] }));
}
