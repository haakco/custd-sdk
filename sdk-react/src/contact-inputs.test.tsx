// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmailInput, type NormalizedPhoneInput, PhoneInput } from "./index.js";

function ControlledPhone({
  onValueChange,
}: {
  onValueChange: (value: string, normalized: NormalizedPhoneInput) => void;
}) {
  const [phone, setPhone] = useState("");
  return (
    <PhoneInput
      defaultRegion="ZA"
      label="Phone"
      value={phone}
      onChange={(next, normalized) => {
        setPhone(next);
        onValueChange(next, normalized);
      }}
    />
  );
}

function ControlledEmail({ onValueChange }: { onValueChange: (value: string) => void }) {
  const [email, setEmail] = useState("");
  return (
    <EmailInput
      label="Email"
      value={email}
      onChange={(next) => {
        setEmail(next);
        onValueChange(next);
      }}
    />
  );
}

afterEach(() => {
  cleanup();
});

describe("PhoneInput", () => {
  it("associates label, region formatting guidance, and error via htmlFor, aria-invalid, and aria-describedby", () => {
    render(
      <PhoneInput
        id="contact-phone"
        defaultRegion="ZA"
        label="Mobile number"
        error="Enter a valid phone number."
        required
      />,
    );

    const input = screen.getByLabelText("Mobile number") as HTMLInputElement;
    expect(input.id).toBe("contact-phone");
    expect(input.type).toBe("tel");
    expect(input.getAttribute("inputmode")).toBe("tel");
    expect(input.getAttribute("autocomplete")).toBe("tel");
    expect(input.required).toBe(true);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("data-custd-region")).toBe("ZA");

    const describedBy = (input.getAttribute("aria-describedby") ?? "").split(" ");
    expect(describedBy).toEqual(["contact-phone-error", "contact-phone-hint"]);

    const errorEl = document.getElementById("contact-phone-error");
    expect(errorEl?.getAttribute("role")).toBe("alert");
    expect(errorEl?.textContent).toBe("Enter a valid phone number.");

    const hintEl = document.getElementById("contact-phone-hint");
    expect(hintEl?.textContent).toContain("+27 82 123 4567");
    expect(hintEl?.textContent).toContain("082 123 4567");
  });

  it("shows US formatting guidance and omits aria-invalid when there is no error", () => {
    render(<PhoneInput defaultRegion="US" label="Phone" disabled />);

    const input = screen.getByLabelText("Phone") as HTMLInputElement;
    expect(input.disabled).toBe(true);
    expect(input.getAttribute("aria-invalid")).toBeNull();

    const hintId = input.getAttribute("aria-describedby");
    expect(hintId).toBeTruthy();
    const hintEl = hintId ? document.getElementById(hintId) : null;
    expect(hintEl?.textContent).toContain("+1 415 555 0100");
    expect(hintEl?.textContent).toContain("(415) 555-0100");
  });

  it("supports custom hints, suppressed hints, and merges external aria-describedby", () => {
    const { rerender } = render(
      <PhoneInput
        id="phone-custom"
        label="Phone"
        hint="Used for SMS verification codes."
        aria-describedby="extra-help"
      />,
    );

    let input = screen.getByLabelText("Phone");
    expect(input.getAttribute("aria-describedby")).toBe("phone-custom-hint extra-help");
    expect(document.getElementById("phone-custom-hint")?.textContent).toBe("Used for SMS verification codes.");

    rerender(<PhoneInput id="phone-custom" label="Phone" hint="" />);
    input = screen.getByLabelText("Phone");
    expect(input.getAttribute("aria-describedby")).toBeNull();
    expect(document.getElementById("phone-custom-hint")).toBeNull();
  });

  it("normalizes ZA national input to E.164 on blur and provides normalized metadata on change", () => {
    const onChange = vi.fn();

    render(<ControlledPhone onValueChange={onChange} />);
    const input = screen.getByLabelText("Phone") as HTMLInputElement;

    fireEvent.change(input, { target: { value: " \u200B082 123 4567\u200F " } });
    expect(onChange).toHaveBeenLastCalledWith(" \u200B082 123 4567\u200F ", {
      cleaned: "082 123 4567",
      e164: "+27821234567",
      region: "ZA",
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+27821234567",
      status: "e164",
    });

    fireEvent.blur(input);
    expect(input.value).toBe("+27821234567");
    expect(onChange).toHaveBeenLastCalledWith("+27821234567", {
      cleaned: "082 123 4567",
      e164: "+27821234567",
      region: "ZA",
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+27821234567",
      status: "e164",
    });
  });

  it("keeps raw national input intact for unmapped valid ISO regions so server parsing is not blocked", () => {
    const onChange = vi.fn();
    let submittedPhone: FormDataEntryValue | null = null;
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submittedPhone = new FormData(event.currentTarget).get("phone");
        }}
      >
        <PhoneInput name="phone" defaultRegion="ZW" label="Phone" defaultValue="077 123 4567" onChange={onChange} />
        <button type="submit">Save</button>
      </form>,
    );

    const input = screen.getByLabelText("Phone") as HTMLInputElement;
    expect(input.getAttribute("data-custd-region")).toBe("ZW");
    fireEvent.change(input, { target: { value: "077 – 123 4567" } });
    expect(onChange).toHaveBeenLastCalledWith("077 – 123 4567", {
      cleaned: "077 - 123 4567",
      e164: null,
      region: "ZW",
      isValidE164: false,
      needsServerParsing: true,
      canSubmit: true,
      submitValue: "077 - 123 4567",
      status: "needs_server_parsing",
    });

    const form = input.closest("form");
    if (!form) throw new Error("expected enclosing form");
    fireEvent.submit(form);
    expect(submittedPhone).toBe("077 - 123 4567");
  });

  it("preserves cleaned incomplete numbers without erasing and respects normalizeOnBlur=false", () => {
    const { rerender } = render(<PhoneInput defaultRegion="ZA" label="Phone" defaultValue={"  123\u200B  "} />);
    const input = screen.getByLabelText("Phone") as HTMLInputElement;

    fireEvent.blur(input);
    expect(input.value).toBe("123");

    rerender(<PhoneInput defaultRegion="ZA" label="Phone" normalizeOnBlur={false} />);
    fireEvent.change(input, { target: { value: "082 123 4567" } });
    fireEvent.blur(input);
    expect(input.value).toBe("082 123 4567");
  });

  it("normalizes phone numbers before enclosing form submission", () => {
    let submittedPhone: FormDataEntryValue | null = null;
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submittedPhone = new FormData(event.currentTarget).get("phone");
        }}
      >
        <PhoneInput name="phone" defaultRegion="US" label="Phone" defaultValue="(415) 555-0100" />
        <button type="submit">Save</button>
      </form>,
    );

    const form = screen.getByLabelText("Phone").closest("form");
    if (!form) throw new Error("expected enclosing form");
    fireEvent.submit(form);
    expect(submittedPhone).toBe("+14155550100");
  });
});

describe("EmailInput", () => {
  it("renders accessible email attributes, label association, hint, and error", () => {
    render(
      <EmailInput
        id="contact-email"
        label="Email address"
        hint="Verification links are sent here."
        error="Enter a valid email address."
        required
      />,
    );

    const input = screen.getByLabelText("Email address") as HTMLInputElement;
    expect(input.id).toBe("contact-email");
    expect(input.type).toBe("email");
    expect(input.getAttribute("autocomplete")).toBe("email");
    expect(input.getAttribute("inputmode")).toBe("email");
    expect(input.getAttribute("autocapitalize")).toBe("none");
    expect(input.getAttribute("spellcheck")).toBe("false");
    expect(input.required).toBe(true);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("contact-email-error contact-email-hint");

    const errorEl = document.getElementById("contact-email-error");
    expect(errorEl?.getAttribute("role")).toBe("alert");
    expect(errorEl?.textContent).toBe("Enter a valid email address.");
    expect(document.getElementById("contact-email-hint")?.textContent).toBe("Verification links are sent here.");
  });

  it("omits aria-invalid and aria-describedby when no error or hint is provided", () => {
    render(<EmailInput label="Recovery email" />);
    const input = screen.getByLabelText("Recovery email");
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(input.getAttribute("aria-describedby")).toBeNull();
  });

  it("trims whitespace and strips Unicode Cf formatting characters on blur", () => {
    const onChange = vi.fn();

    render(<ControlledEmail onValueChange={onChange} />);
    const input = screen.getByLabelText("Email") as HTMLInputElement;
    const dirty = "\u00A0\uFEFF\u200Bada\u200E@\u202Aexample\u00AD.com\u2060\u00A0";

    fireEvent.change(input, { target: { value: dirty } });
    expect(input.value).toBe(dirty);

    fireEvent.blur(input);
    expect(input.value).toBe("ada@example.com");
    expect(onChange).toHaveBeenLastCalledWith("ada@example.com");
  });

  it("trims whitespace and strips Unicode Cf characters on form submit even without blur", () => {
    const onChange = vi.fn();
    let submittedFormData: FormDataEntryValue | null = null;

    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submittedFormData = new FormData(event.currentTarget).get("email");
        }}
      >
        <EmailInput
          name="email"
          label="Email"
          defaultValue={" \u200Bgrace\u200C@example.com\uFEFF "}
          onChange={onChange}
        />
        <button type="submit">Submit</button>
      </form>,
    );

    const input = screen.getByLabelText("Email") as HTMLInputElement;
    const form = input.closest("form");
    if (!form) throw new Error("expected enclosing form");

    fireEvent.submit(form);
    expect(submittedFormData).toBe("grace@example.com");
    expect(input.value).toBe("grace@example.com");
    expect(onChange).toHaveBeenCalledWith("grace@example.com");
  });
});
