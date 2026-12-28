// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { BrowserSignIn } from "@haakco/custd-sdk";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createBillingPlanFetcher } from "./billing-plan.js";
import { CustdCsvImporter } from "./csv-importer.js";
import { createNotificationInboxHandlers, createNotificationPreferencesHandlers } from "./notifications.js";
import { CustdSessionProvider } from "./session.js";
import { CustdOrgSwitcher, CustdTeamManager } from "./teams.js";

// The components against the answers the app-user gateway gives in every SDK.

type Case = {
  name: string;
  request: { method: string; path: string; body?: Record<string, unknown> };
  response: { status: number; body?: unknown };
};
const fixture = JSON.parse(readFileSync("../contract-fixtures/app-user-gateway.json", "utf8")) as {
  prefix: string;
  cases: Case[];
};

/** Answers each request with the first fixture case of that method and path, and records what was sent. */
function stubGateway(override?: Case) {
  const cases = override ? [override, ...fixture.cases] : fixture.cases;
  const calls: { method: string; path: string; body: unknown; expected?: Record<string, unknown> }[] = [];
  const answer = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const found = cases.find((c) => `${fixture.prefix}${c.request.path}` === url && c.request.method === method);
    if (!found) throw new Error(`the gateway has no route for ${method} ${url}`);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path: found.request.path, body, expected: found.request.body });
    const status = found.response.status;
    return new Response(status === 204 ? null : JSON.stringify(found.response.body), { status });
  });
  vi.stubGlobal("fetch", answer);
  return calls;
}

function named(name: string): Case {
  const found = fixture.cases.find((c) => c.name === name);
  if (!found) throw new Error(`no fixture case: ${name}`);
  return found;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("runs a whole import against the gateway's own answers", async () => {
  const calls = stubGateway();
  render(<CustdCsvImporter />);

  const file = new File(['Title\nPack boxes\n""\n'], "tasks.csv", { type: "text/csv" });
  fireEvent.change(screen.getByLabelText("Choose CSV file"), { target: { files: [file] } });
  expect(await screen.findByLabelText("Task title (required)")).toBeTruthy();
  expect(calls[0].body).toEqual({ filename: "tasks.csv", csvContent: 'Title\nPack boxes\n""\n' });

  fireEvent.click(screen.getByRole("button", { name: "Apply mapping" }));
  fireEvent.change(await screen.findByLabelText("Row 2 Task title"), { target: { value: "Call" } });
  fireEvent.click(screen.getByRole("button", { name: "Save row fixes" }));
  await waitFor(() => expect(calls[calls.length - 1]?.path).toMatch(/\/rows$/));
  expect(calls[calls.length - 1]?.body).toEqual(calls[calls.length - 1]?.expected);

  fireEvent.click(await screen.findByRole("button", { name: "Commit import (1 valid)" }));
  expect(await screen.findByText("Committed 1 rows (1 skipped).")).toBeTruthy();
  expect(calls[calls.length - 1]?.body).toEqual({ skipInvalid: true });

  fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
  expect(await screen.findByText(/Import undone/)).toBeTruthy();
});

it("keeps a member's name after a role change, and withdraws an invitation", async () => {
  const roster = structuredClone(
    named("lists the roster of the token's organisation, ignoring an organisation in the query"),
  );
  const body = roster.response.body as { members: Record<string, unknown>[] };
  body.members = [
    { ...body.members[0], displayName: "Ada" },
    { ...body.members[0], membershipId: "other-admin", displayName: "Grace", emailVerified: false },
  ];
  const calls = stubGateway(roster);
  render(<CustdTeamManager />);
  expect(await screen.findAllByText("Not verified")).toHaveLength(1);

  fireEvent.change(await screen.findByLabelText("Role for Ada", { selector: "select" }), {
    target: { value: "member" },
  });
  expect(await screen.findByText("Updated Ada to member.")).toBeTruthy();
  expect((screen.getByLabelText("Role for Ada", { selector: "select" }) as HTMLSelectElement).value).toBe("member");

  fireEvent.click(screen.getByRole("button", { name: "Withdraw invitation to new@example.test" }));
  expect(await screen.findByText("Withdrew the invitation to new@example.test.")).toBeTruthy();
  expect(calls[calls.length - 1]?.method).toBe("DELETE");
  expect(screen.queryByRole("heading", { name: "Pending invitations" })).toBeNull();
});

it("shows the message of a refusal, not its JSON", async () => {
  stubGateway({ ...named("needs a sign-in"), request: { method: "GET", path: "/team/members" } });
  render(<CustdTeamManager />);
  expect((await screen.findByRole("alert")).textContent).toBe("Sign in again to continue.");
});

it("shows the token's organisation and switches by a new sign-in", async () => {
  stubGateway();
  const navigate = vi.fn();
  const entries = new Map<string, string>();
  const client = new BrowserSignIn({
    issuer: "https://auth.example.com/",
    authorizationEndpoint: "https://auth.example.com/oauth2/auth",
    tokenEndpoint: "https://auth.example.com/oauth2/token",
    clientId: "app-client",
    redirectUri: "https://app.example.com/callback",
    storage: {
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => void entries.set(key, value),
      removeItem: (key) => void entries.delete(key),
    },
    navigate,
  });
  render(
    <CustdSessionProvider client={client}>
      <CustdOrgSwitcher />
    </CustdSessionProvider>,
  );

  const trigger = screen.getByRole("button", { name: "Active organisation" });
  await waitFor(() => expect(trigger.textContent).toContain("Alpha"));
  fireEvent.click(trigger);
  expect(screen.getByText("To switch, sign in again and choose the organisation.")).toBeTruthy();
  fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Beta/ }));
  await waitFor(() =>
    expect(navigate).toHaveBeenCalledWith(expect.stringContaining("https://auth.example.com/oauth2/auth")),
  );
  expect(trigger.textContent).toContain("Alpha");
});

it("uses gateway routes for the inbox, preferences and plan", async () => {
  const calls = stubGateway();
  const inbox = createNotificationInboxHandlers();
  const preferences = createNotificationPreferencesHandlers();
  const page = await inbox.loadInbox();
  await inbox.markRead(page.items[0].id);
  await inbox.markAllRead();
  await preferences.savePreferences(await preferences.loadPreferences());
  expect((await createBillingPlanFetcher()())?.plan?.name).toBe("Starter");
  expect(calls).toHaveLength(6);
});
