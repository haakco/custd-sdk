// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  type ContactEmailPoint,
  type ContactPhonePoint,
  ContactStatusBadges,
  PrimaryBadge,
  VerifiedBadge,
} from "./index.js";

afterEach(() => {
  cleanup();
});

describe("VerifiedBadge and PrimaryBadge", () => {
  it("renders all verification states with semantic data-custd-badge hooks and no inline styles", () => {
    const { rerender } = render(<VerifiedBadge status="verified" />);
    let badge = screen.getByText("Verified");
    expect(badge.getAttribute("data-custd-badge")).toBe("verified");
    expect(badge.getAttribute("style")).toBeNull();

    rerender(<VerifiedBadge status="unverified" />);
    badge = screen.getByText("Unverified");
    expect(badge.getAttribute("data-custd-badge")).toBe("unverified");
    expect(badge.getAttribute("style")).toBeNull();

    rerender(<VerifiedBadge status="pending" />);
    badge = screen.getByText("Pending verification");
    expect(badge.getAttribute("data-custd-badge")).toBe("pending");
    expect(badge.getAttribute("style")).toBeNull();
  });

  it("supports boolean shorthand props and custom labels on VerifiedBadge", () => {
    const { rerender } = render(<VerifiedBadge verified />);
    expect(screen.getByText("Verified").getAttribute("data-custd-badge")).toBe("verified");

    rerender(<VerifiedBadge verified={false} pending />);
    expect(screen.getByText("Pending verification").getAttribute("data-custd-badge")).toBe("pending");

    rerender(<VerifiedBadge verified={false} labels={{ unverified: "Not confirmed" }} />);
    expect(screen.getByText("Not confirmed").getAttribute("data-custd-badge")).toBe("unverified");
  });

  it("renders PrimaryBadge only when primary and supports custom labels", () => {
    const { rerender } = render(<PrimaryBadge />);
    const badge = screen.getByText("Primary");
    expect(badge.getAttribute("data-custd-badge")).toBe("primary");
    expect(badge.getAttribute("style")).toBeNull();

    rerender(<PrimaryBadge label="Default" />);
    expect(screen.getByText("Default").getAttribute("data-custd-badge")).toBe("primary");

    rerender(<PrimaryBadge isPrimary={false} />);
    expect(screen.queryByText("Primary")).toBeNull();
  });
});

describe("ContactStatusBadges", () => {
  it("renders Primary and Verified badges for a verified primary ContactPhonePoint", () => {
    const phone: ContactPhonePoint = {
      id: "cp_phone_1",
      e164: "+27821234567",
      epp: "+27.821234567",
      international: "+27 82 123 4567",
      national: "082 123 4567",
      numberType: "mobile",
      isPrimary: true,
      verified: true,
      verifiedAt: "2026-12-30T10:00:00Z",
      verificationMethod: "sms_code",
    };

    const { container } = render(<ContactStatusBadges contact={phone} />);

    const group = container.querySelector("[data-custd-badge-group]");
    expect(group).toBeTruthy();
    expect(screen.getByText("Primary").getAttribute("data-custd-badge")).toBe("primary");
    expect(screen.getByText("Verified").getAttribute("data-custd-badge")).toBe("verified");
  });

  it("renders Pending verification without Primary for a secondary pending ContactEmailPoint", () => {
    const email: ContactEmailPoint = {
      id: "cp_email_2",
      email: "billing@example.com",
      isPrimary: false,
      verified: false,
      pendingVerification: true,
      verifiedAt: null,
      verificationMethod: null,
    };

    render(<ContactStatusBadges contact={email} />);

    expect(screen.queryByText("Primary")).toBeNull();
    expect(screen.getByText("Pending verification").getAttribute("data-custd-badge")).toBe("pending");
  });

  it("renders Verified badge for a provider_asserted ContactEmailPoint", () => {
    const email: ContactEmailPoint = {
      id: "cp_email_3",
      email: "idp@example.com",
      isPrimary: true,
      verified: true,
      verifiedAt: "2026-12-30T10:00:00Z",
      verificationMethod: "provider_asserted",
    };

    render(<ContactStatusBadges contact={email} />);

    expect(screen.getByText("Primary").getAttribute("data-custd-badge")).toBe("primary");
    expect(screen.getByText("Verified").getAttribute("data-custd-badge")).toBe("verified");
  });

  it("renders Unverified when unverified and allows direct prop overrides", () => {
    render(<ContactStatusBadges isPrimary={false} verified={false} data-testid="recovery-status" />);

    expect(screen.getByTestId("recovery-status").hasAttribute("data-custd-badge-group")).toBe(true);
    expect(screen.queryByText("Primary")).toBeNull();
    expect(screen.getByText("Unverified").getAttribute("data-custd-badge")).toBe("unverified");
  });
});
