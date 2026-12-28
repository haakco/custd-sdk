// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type CustdBillingPlanData, CustdBillingPlanScreen } from "./billing-plan.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CustdBillingPlanScreen", () => {
  it("renders plan details, usage progress bars, features, and upgrade callback", async () => {
    const onUpgrade = vi.fn();
    const data: CustdBillingPlanData = {
      plan: {
        planKey: "growth",
        name: "Growth Plan",
        monthlyPriceCents: 4900,
        currency: "USD",
        features: ["Unlimited tasks", "Custom webhooks", "Audit log export"],
        limits: { seats: 10, storage_gb: 50 },
      },
      subscription: {
        planKey: "growth",
        status: "active",
        currentPeriodEnd: "2027-01-25",
      },
      usage: { seats: 8, storage_gb: 20 },
    };

    render(<CustdBillingPlanScreen data={data} onUpgrade={onUpgrade} />);

    expect(screen.getByText("Growth Plan")).toBeTruthy();
    expect(screen.getByText("$49.00 / month")).toBeTruthy();
    expect(screen.getByText("Custom webhooks")).toBeTruthy();

    const seatsBar = screen.getByRole("progressbar", { name: "Seats usage" });
    expect(seatsBar.getAttribute("aria-valuenow")).toBe("8");
    expect(seatsBar.getAttribute("aria-valuemax")).toBe("10");

    fireEvent.click(screen.getByRole("button", { name: "Upgrade plan" }));
    await waitFor(() => expect(onUpgrade).toHaveBeenCalledWith("growth"));
  });

  it("displays an assertive failed-payment grace notice when past_due or in grace", () => {
    const data: CustdBillingPlanData = {
      plan: {
        planKey: "starter",
        name: "Starter Plan",
        monthlyPriceCents: 1900,
        currency: "USD",
        failedPaymentAction: "downgrade_to_free",
        features: ["Up to 5 team members"],
        limits: { seats: 5 },
      },
      subscription: {
        planKey: "starter",
        status: "past_due",
        graceEndsAt: "2026-12-31",
      },
      usage: { seats: 5 },
    };

    render(<CustdBillingPlanScreen data={data} />);

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toMatch(/Payment failed/i);
    expect(alert.textContent).toContain("2026-12-31");
    expect(alert.textContent).toContain("downgrade to free");
  });

  it("displays a polite trial notice while trialing", () => {
    const data: CustdBillingPlanData = {
      plan: {
        planKey: "pro",
        name: "Pro Plan",
        features: [],
        limits: {},
      },
      subscription: {
        planKey: "pro",
        status: "trialing",
        trialEndsAt: "2027-01-10",
      },
    };

    render(<CustdBillingPlanScreen data={data} />);

    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("Trial active");
    expect(notice.textContent).toContain("2027-01-10");
  });

  it("says there is no plan, without an error, when the app answers 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ message: "Not found." }), { status: 404 })),
    );
    render(<CustdBillingPlanScreen />);
    expect(await screen.findByText("No subscription plan is configured for this organisation.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows other failures as an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ message: "Billing is unavailable." }), { status: 503 })),
    );
    render(<CustdBillingPlanScreen />);
    expect((await screen.findByRole("alert")).textContent).toBe("Billing is unavailable.");
  });
});
