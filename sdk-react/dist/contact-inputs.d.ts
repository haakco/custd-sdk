import { type FocusEvent, type ReactNode, type Ref } from "react";
import { type NormalizedPhoneInput } from "./contact-points.js";
export type PhoneInputProps = {
    /** ISO 3166-1 alpha-2 region code (e.g. `"ZA"`, `"US"`) used for formatting guidance and E.164 normalization. */
    defaultRegion?: string;
    /** Controlled input value. Omit to use uncontrolled state with `defaultValue`. */
    value?: string;
    /** Initial value when uncontrolled. */
    defaultValue?: string;
    /** Called on user edits and normalization with the current string and its E.164 normalization summary. */
    onChange?: (value: string, normalized: NormalizedPhoneInput) => void;
    onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
    /** Visible `<label>` content associated with the input via `htmlFor`. */
    label?: ReactNode;
    /** Custom formatting guidance. Defaults to region-aware guidance; pass `""` or `null` to omit. */
    hint?: ReactNode;
    /** Validation or server error message linked via `aria-describedby` and `aria-invalid`. */
    error?: ReactNode;
    id?: string;
    name?: string;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    readOnly?: boolean;
    autoComplete?: string;
    /** When true (default), normalizes to E.164 (or cleaned text) on blur and enclosing form submit. */
    normalizeOnBlur?: boolean;
    className?: string;
    inputClassName?: string;
    inputRef?: Ref<HTMLInputElement>;
    "aria-label"?: string;
    "aria-describedby"?: string;
};
/**
 * Region-aware, accessible phone input primitive.
 *
 * Guides users on international (`+...`) and national formatting for `defaultRegion`, associates `<label>`,
 * hint, and error text via `htmlFor` and `aria-describedby`, and normalizes clean phone values without
 * external runtime dependencies.
 */
export declare function PhoneInput({ defaultRegion, value, defaultValue, onChange, onBlur, label, hint, error, id, name, placeholder, disabled, required, readOnly, autoComplete, normalizeOnBlur, className, inputClassName, inputRef, "aria-label": ariaLabel, "aria-describedby": ariaDescribedBy, }: PhoneInputProps): import("react").JSX.Element;
export type EmailInputProps = {
    /** Controlled email value. Omit to use uncontrolled state with `defaultValue`. */
    value?: string;
    /** Initial value when uncontrolled. */
    defaultValue?: string;
    /** Called on edits and whenever blur/submit trims whitespace or invisible `Cf` characters. */
    onChange?: (value: string) => void;
    onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
    /** Visible `<label>` content associated with the input via `htmlFor`. */
    label?: ReactNode;
    /** Optional guidance text linked via `aria-describedby`. */
    hint?: ReactNode;
    /** Validation or server error message linked via `aria-describedby` and `aria-invalid`. */
    error?: ReactNode;
    id?: string;
    name?: string;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    readOnly?: boolean;
    autoComplete?: string;
    className?: string;
    inputClassName?: string;
    inputRef?: Ref<HTMLInputElement>;
    "aria-label"?: string;
    "aria-describedby"?: string;
};
/**
 * Accessible email input primitive that trims surrounding whitespace and strips invisible Unicode
 * formatting characters (`Cf`) on blur and enclosing form submit.
 */
export declare function EmailInput({ value, defaultValue, onChange, onBlur, label, hint, error, id, name, placeholder, disabled, required, readOnly, autoComplete, className, inputClassName, inputRef, "aria-label": ariaLabel, "aria-describedby": ariaDescribedBy, }: EmailInputProps): import("react").JSX.Element;
