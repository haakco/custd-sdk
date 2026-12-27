// @vitest-environment jsdom
import type { BrowserSignIn } from "@haakco/custd-sdk";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustdSessionProvider } from "./session.js";
import { type CustdOrganisationMembership, CustdOrgSwitcher, CustdTeamManager, type CustdTeamMember } from "./teams.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SAMPLE_ORGS: CustdOrganisationMembership[] = [
  { organisationId: "org-alpha", name: "Alpha Clinic", role: "administrator" },
  { organisationId: "org-beta", name: "Beta Clinic", role: "member" },
  { organisationId: "org-gamma", name: "Gamma Dental", role: "billing" },
];

describe("CustdOrgSwitcher", () => {
  it("lists organisations with roles, supports keyboard navigation, and calls onSwitch", async () => {
    const onSwitch = vi.fn();
    render(<CustdOrgSwitcher organisations={SAMPLE_ORGS} currentOrganisationId="org-alpha" onSwitch={onSwitch} />);

    const trigger = screen.getByRole("button", { name: "Active organisation" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("listbox");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).toContain("Alpha Clinic");
    expect(trigger.textContent).toContain("administrator");

    // Open with ArrowDown and navigate with ArrowDown / Escape.
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const alphaOption = screen.getByRole("option", { name: /Alpha Clinic/i });
    const betaOption = screen.getByRole("option", { name: /Beta Clinic/i });
    expect(alphaOption.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(alphaOption);

    fireEvent.keyDown(alphaOption, { key: "ArrowDown" });
    expect(document.activeElement).toBe(betaOption);

    // Escape closes and restores focus to trigger.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);

    // Reopen and switch to Beta Clinic.
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: /Beta Clinic/i }));
    await waitFor(() => expect(onSwitch).toHaveBeenCalledWith("org-beta"));
  });

  it("loads organisations from the default endpoint when not provided directly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ organisations: SAMPLE_ORGS }), {
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    render(<CustdOrgSwitcher currentOrganisationId="org-beta" onSwitch={() => undefined} />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Active organisation" }).textContent).toContain("Beta Clinic"),
    );
  });

  it("passes organisationId to session.signIn when switching without onSwitch", async () => {
    const signIn = vi.fn(async () => undefined);
    const state = { status: "signed_out" as const };
    const client = {
      restore: vi.fn(async () => ({ state })),
      subscribe: vi.fn(() => () => undefined),
      getState: vi.fn(() => state),
      signIn,
      signOut: vi.fn(() => ({})),
    } as unknown as BrowserSignIn;

    render(
      <CustdSessionProvider client={client}>
        <CustdOrgSwitcher organisations={SAMPLE_ORGS} currentOrganisationId="org-alpha" />
      </CustdSessionProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Active organisation" }));
    fireEvent.click(screen.getByRole("option", { name: /Beta Clinic/i }));
    await waitFor(() => expect(signIn).toHaveBeenCalledWith({ organisationId: "org-beta" }));
  });
});

describe("CustdTeamManager", () => {
  const ONE_ADMIN_MEMBERS: CustdTeamMember[] = [
    {
      membershipId: "m-1",
      subject: "user-ada",
      displayName: "Ada Lovelace",
      email: "ada@clinic.test",
      role: "administrator",
    },
    {
      membershipId: "m-2",
      subject: "user-grace",
      displayName: "Grace Hopper",
      email: "grace@clinic.test",
      role: "member",
    },
  ];

  it("invites colleagues, changes roles, removes members, and protects the last administrator", async () => {
    const onInvite = vi.fn(async (input) => ({
      invitation: {
        invitationId: "inv-1",
        email: input.email,
        role: input.role,
        state: "pending",
      },
    }));
    const onChangeRole = vi.fn(async (membershipId: string, role: string) => ({
      ...ONE_ADMIN_MEMBERS[1],
      membershipId,
      role,
    }));
    const onRemoveMember = vi.fn(async () => undefined);

    render(
      <CustdTeamManager
        members={ONE_ADMIN_MEMBERS}
        currentSubject="user-ada"
        onInvite={onInvite}
        onChangeRole={onChangeRole}
        onRemoveMember={onRemoveMember}
      />,
    );

    // Last administrator controls are disabled with an accessible explanation.
    const adaRole = screen.getByLabelText("Role for Ada Lovelace") as HTMLSelectElement;
    const adaRemove = screen.getByRole("button", { name: "Remove Ada Lovelace" }) as HTMLButtonElement;
    expect(adaRole.disabled).toBe(true);
    expect(adaRemove.disabled).toBe(true);
    const describedById = adaRemove.getAttribute("aria-describedby");
    expect(describedById).toBeTruthy();
    expect(document.getElementById(describedById ?? "")?.textContent).toMatch(/last administrator/i);

    // Invite a new colleague.
    fireEvent.change(screen.getByLabelText("Colleague email"), { target: { value: "linus@clinic.test" } });
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "administrator" } });
    fireEvent.click(screen.getByRole("button", { name: "Send invite" }));
    await waitFor(() =>
      expect(onInvite).toHaveBeenCalledWith({
        email: "linus@clinic.test",
        role: "administrator",
        roles: ["administrator"],
      }),
    );
    expect(screen.getByText("linus@clinic.test")).toBeTruthy();

    // Promote Grace to administrator -> Ada is no longer the last administrator.
    const graceRole = screen.getByLabelText("Role for Grace Hopper") as HTMLSelectElement;
    fireEvent.change(graceRole, { target: { value: "administrator" } });
    await waitFor(() => expect(onChangeRole).toHaveBeenCalledWith("m-2", "administrator"));
    expect((screen.getByRole("button", { name: "Remove Ada Lovelace" }) as HTMLButtonElement).disabled).toBe(false);

    // Remove Grace.
    fireEvent.click(screen.getByRole("button", { name: "Remove Grace Hopper" }));
    await waitFor(() => expect(onRemoveMember).toHaveBeenCalledWith("m-2"));
    expect(screen.queryByText("Grace Hopper")).toBeNull();
  });

  it("restricts assignable roles in the UI so non-admins cannot escalate privileges", () => {
    render(
      <CustdTeamManager
        members={ONE_ADMIN_MEMBERS}
        assignableRoles={["member"]}
        onInvite={vi.fn(async () => undefined)}
      />,
    );

    const inviteRoleSelect = screen.getByLabelText("Role") as HTMLSelectElement;
    const optionValues = [...inviteRoleSelect.options].map((option) => option.value);
    expect(optionValues).toEqual(["member"]);

    // Cannot edit or remove the higher-privileged administrator.
    expect((screen.getByLabelText("Role for Ada Lovelace") as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Remove Ada Lovelace" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
