// @vitest-environment jsdom
import type { CurrentAppProfile, CurrentAppProfileField } from "@haakco/custd-sdk/browser";
import { notifyManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustdAccountMenu, currentAppProfileIdentity } from "./account-menu.js";

function field(fieldKey: string, value: string | undefined, present = value !== undefined): CurrentAppProfileField {
  return {
    fieldKey,
    present,
    initialized: present,
    required: false,
    editableBy: "user",
    editable: true,
    ...(value === undefined ? {} : { value }),
  };
}

const profile = (...fields: CurrentAppProfileField[]): CurrentAppProfile => ({ fields, phoneNumberVerified: false });

/**
 * Waits until every read has been drawn. A time-limited `findBy` also counts its own first role lookup, which
 * can use up the whole limit on a busy machine.
 */
const readsDrawn = (queries: QueryClient) =>
  act(
    () =>
      new Promise<void>((resolve) => {
        const check = () => {
          if (queries.isFetching() === 0) notifyManager.schedule(resolve);
        };
        queries.getQueryCache().subscribe(check);
        check();
      }),
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("currentAppProfileIdentity", () => {
  it("prefers the display name, then given and family name, and keeps only present values", () => {
    expect(
      currentAppProfileIdentity(profile(field("display_name", " Sam "), field("given_name", "Samantha"))).name,
    ).toBe("Sam");
    expect(
      currentAppProfileIdentity(profile(field("given_name", "Ada"), field("family_name", "Lovelace"))),
    ).toMatchObject({ name: "Ada Lovelace", initials: "AL" });
    expect(currentAppProfileIdentity(profile(field("display_name", "Hidden", false)))).toEqual({
      name: null,
      initials: null,
      email: null,
      managedPhoto: false,
      pictureUrl: null,
    });
  });

  it("keeps a provider photo only when it is HTTPS", () => {
    expect(currentAppProfileIdentity(profile(field("picture_url", "https://p.example/a.png"))).pictureUrl).toBe(
      "https://p.example/a.png",
    );
    expect(currentAppProfileIdentity(profile(field("picture_url", "javascript:alert(1)"))).pictureUrl).toBeNull();
  });
});

describe("CustdAccountMenu", () => {
  it("opens from the avatar, shows who is signed in, and closes on Escape back to the button", async () => {
    const body = profile(
      field("given_name", "Ada"),
      field("family_name", "Lovelace"),
      field("contact_email", "ada@example.com"),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })),
    );
    const onSignOut = vi.fn();
    const queries = new QueryClient();
    render(
      <QueryClientProvider client={queries}>
        <CustdAccountMenu
          issuer="https://auth.example.com"
          apiBaseUrl="https://api.example.com"
          accessToken={() => "t"}
          onSignOut={onSignOut}
        />
      </QueryClientProvider>,
    );
    await readsDrawn(queries);
    const button = screen.getByRole("button", { name: "Account: Ada Lovelace" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("AL")).toBeTruthy();

    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("ada@example.com")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledOnce();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("still offers settings and sign out when the profile cannot be read from a plain-HTTP API", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CustdAccountMenu
          issuer="https://auth.example.com"
          apiBaseUrl="http://api.example.test"
          accessToken={() => "t"}
          onSignOut={() => undefined}
        />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
  });

  it("shows the verified sign-in email from the ID token, never an unverified one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(profile(field("display_name", "Ada"))), {
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    const token = (claims: object) => `e30.${btoa(JSON.stringify({ sub: "s", ...claims })).replace(/=+$/, "")}.sig`;
    const menu = (queries: QueryClient, idToken: string) => (
      <QueryClientProvider client={queries}>
        <CustdAccountMenu
          issuer="https://auth.example.com"
          apiBaseUrl="https://api.example.com"
          accessToken={() => "t"}
          idToken={idToken}
          onSignOut={() => undefined}
        />
      </QueryClientProvider>
    );
    const verified = new QueryClient();
    const view = render(menu(verified, token({ email: "ada@sign.in", email_verified: true })));
    await readsDrawn(verified);
    fireEvent.click(screen.getByRole("button", { name: "Account: Ada" }));
    expect(screen.getByText("ada@sign.in")).toBeTruthy();
    view.unmount();
    const unverified = new QueryClient();
    render(menu(unverified, token({ email: "ada@sign.in", email_verified: false })));
    await readsDrawn(unverified);
    fireEvent.click(screen.getByRole("button", { name: "Account: Ada" }));
    expect(screen.queryByText("ada@sign.in")).toBeNull();
  });
});
