// @vitest-environment jsdom
import { CurrentAppProfileClient } from "@haakco/custd-sdk/browser";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCurrentAppProfile } from "./current-app-profile.js";

afterEach(cleanup);

function ProfileName({ client }: { client: CurrentAppProfileClient | null }) {
  const profile = useCurrentAppProfile(client);
  if (!profile.data) return <p>{profile.fetchStatus}</p>;
  return <p>{profile.data.address?.formatted ?? profile.data.fields[0]?.value}</p>;
}

function renderWith(client: CurrentAppProfileClient | null) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProfileName client={client} />
    </QueryClientProvider>,
  );
}

describe("useCurrentAppProfile", () => {
  it("reads nothing while signed out, then reads the member's typed profile", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ fields: [], address: { formatted: "Cape Town\nZA" }, phoneNumberVerified: false }),
    );
    renderWith(null);
    expect(screen.getByText("idle")).toBeTruthy();
    cleanup();

    renderWith(
      new CurrentAppProfileClient({ apiBaseUrl: "https://api.custd.test", accessToken: () => "token", fetch }),
    );
    await waitFor(() => expect(screen.getByText(/Cape Town/)).toBeTruthy());
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
