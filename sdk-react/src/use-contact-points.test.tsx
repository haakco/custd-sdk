// @vitest-environment jsdom
import { CurrentAppProfileClient } from "@haakco/custd-sdk/browser";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useContactPoints } from "./use-contact-points.js";

afterEach(cleanup);

function ContactPointsDemo({ client }: { client: CurrentAppProfileClient | null }) {
  const contacts = useContactPoints(client);
  if (!contacts.data) return <p>{contacts.fetchStatus}</p>;
  return (
    <div>
      <p data-testid="region">{contacts.defaultPhoneRegion ?? "none"}</p>
      <p data-testid="emails">{contacts.emails.map((item) => item.email).join(",")}</p>
      <p data-testid="phones">{contacts.phones.map((item) => item.e164).join(",")}</p>
      <button type="button" onClick={() => contacts.addEmail.mutate({ email: "second@example.com" })}>
        Add email
      </button>
      <button type="button" onClick={() => contacts.removePhone.mutate("phone-1")}>
        Remove phone
      </button>
    </div>
  );
}

function renderDemo(client: CurrentAppProfileClient | null) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ContactPointsDemo client={client} />
    </QueryClientProvider>,
  );
}

describe("useContactPoints", () => {
  it("stays idle while signed out, then loads contact points and applies mutations", async () => {
    renderDemo(null);
    expect(screen.getByText("idle")).toBeTruthy();
    cleanup();

    const emails = [
      {
        id: "email-1",
        email: "ada@example.com",
        isPrimary: true,
        verified: true,
        createdAt: "2026-11-20T06:00:00Z",
        updatedAt: "2026-11-20T06:00:00Z",
      },
    ];
    let phones = [
      {
        id: "phone-1",
        e164: "+27821234567",
        international: "+27 82 123 4567",
        isPrimary: true,
        verified: false,
        createdAt: "2026-11-20T06:00:00Z",
        updatedAt: "2026-11-20T06:00:00Z",
      },
    ];

    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      const pathname = new URL(req.url).pathname;
      if (req.method === "GET" && pathname === "/api/v1/app/profile/contacts") {
        return Response.json({ emails, phones, defaultPhoneRegion: "ZA" });
      }
      if (req.method === "POST" && pathname === "/api/v1/app/profile/contacts/emails") {
        const created = {
          id: "email-2",
          email: "second@example.com",
          isPrimary: false,
          verified: false,
          createdAt: "2026-11-20T06:01:00Z",
          updatedAt: "2026-11-20T06:01:00Z",
        };
        emails.push(created);
        return Response.json(created, { status: 201 });
      }
      if (req.method === "DELETE" && pathname === "/api/v1/app/profile/contacts/phones/phone-1") {
        phones = [];
        return Response.json({ emails, phones, defaultPhoneRegion: "ZA" });
      }
      return new Response("not found", { status: 404 });
    });

    renderDemo(
      new CurrentAppProfileClient({ apiBaseUrl: "https://api.custd.test", accessToken: () => "token", fetch }),
    );

    await waitFor(() => expect(screen.getByTestId("region").textContent).toBe("ZA"));
    expect(screen.getByTestId("emails").textContent).toBe("ada@example.com");
    expect(screen.getByTestId("phones").textContent).toBe("+27821234567");

    fireEvent.click(screen.getByText("Add email"));
    await waitFor(() => expect(screen.getByTestId("emails").textContent).toBe("ada@example.com,second@example.com"));

    fireEvent.click(screen.getByText("Remove phone"));
    await waitFor(() => expect(screen.getByTestId("phones").textContent).toBe(""));
  });
});
