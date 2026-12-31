import {
  type ChangeEvent,
  type FocusEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  formatPhoneGuidance,
  formatPhonePlaceholder,
  type NormalizedPhoneInput,
  normalizeEmailInput,
  normalizePhoneInput,
  normalizeRegionCode,
} from "./contact-points.js";

function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (!ref) return;
  if (typeof ref === "function") {
    ref(value);
  } else {
    ref.current = value;
  }
}

function hasRenderableContent(node: ReactNode): boolean {
  if (node === undefined || node === null || typeof node === "boolean") return false;
  if (typeof node === "string") return node.trim() !== "";
  return true;
}

function joinDescribedBy(...ids: Array<string | undefined>): string | undefined {
  const tokens = ids
    .flatMap((id) => (id ? id.trim().split(/\s+/) : []))
    .filter((token, index, list) => token !== "" && list.indexOf(token) === index);
  return tokens.length > 0 ? tokens.join(" ") : undefined;
}

function useFormSubmitNormalization(
  inputRef: { current: HTMLInputElement | null },
  normalizeCurrentValue: (raw: string) => void,
): void {
  const callbackRef = useRef(normalizeCurrentValue);
  callbackRef.current = normalizeCurrentValue;

  useEffect(() => {
    const input = inputRef.current;
    const form = input?.form;
    if (!input || !form) return;

    const onFormSubmit = () => {
      callbackRef.current(input.value);
    };

    form.addEventListener("submit", onFormSubmit, { capture: true });
    return () => {
      form.removeEventListener("submit", onFormSubmit, { capture: true });
    };
  }, [inputRef]);
}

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
export function PhoneInput({
  defaultRegion,
  value,
  defaultValue = "",
  onChange,
  onBlur,
  label,
  hint,
  error,
  id,
  name,
  placeholder,
  disabled,
  required,
  readOnly,
  autoComplete = "tel",
  normalizeOnBlur = true,
  className,
  inputClassName,
  inputRef,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
}: PhoneInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const internalRef = useRef<HTMLInputElement | null>(null);
  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const currentValue = isControlled ? value : uncontrolledValue;

  const normalizedRegion = normalizeRegionCode(defaultRegion);
  const resolvedHint = hint === undefined ? formatPhoneGuidance(defaultRegion) : hint;
  const resolvedPlaceholder = placeholder ?? formatPhonePlaceholder(defaultRegion);
  const showError = hasRenderableContent(error);
  const showHint = hasRenderableContent(resolvedHint);
  const describedBy = joinDescribedBy(showError ? errorId : undefined, showHint ? hintId : undefined, ariaDescribedBy);

  const commitValue = useCallback(
    (nextValue: string, normalized: NormalizedPhoneInput) => {
      if (!isControlled) {
        setUncontrolledValue(nextValue);
      }
      if (internalRef.current && internalRef.current.value !== nextValue) {
        internalRef.current.value = nextValue;
      }
      onChange?.(nextValue, normalized);
    },
    [isControlled, onChange],
  );

  const applyNormalization = useCallback(
    (rawValue: string) => {
      if (!normalizeOnBlur || disabled || readOnly) return;
      const normalized = normalizePhoneInput(rawValue, defaultRegion);
      const nextValue = normalized.e164 ?? normalized.cleaned;
      if (nextValue !== rawValue) {
        commitValue(nextValue, normalized);
      }
    },
    [commitValue, defaultRegion, disabled, normalizeOnBlur, readOnly],
  );

  useFormSubmitNormalization(internalRef, applyNormalization);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const nextValue = event.target.value;
    commitValue(nextValue, normalizePhoneInput(nextValue, defaultRegion));
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    applyNormalization(event.target.value);
    onBlur?.(event);
  }

  function setRefs(element: HTMLInputElement | null) {
    internalRef.current = element;
    assignRef(inputRef, element);
  }

  return (
    <div
      className={className}
      data-custd-field=""
      data-custd-phone-input=""
      data-custd-region={normalizedRegion ?? undefined}
    >
      {hasRenderableContent(label) && <label htmlFor={inputId}>{label}</label>}
      <input
        ref={setRefs}
        id={inputId}
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete={autoComplete}
        className={inputClassName}
        value={currentValue}
        placeholder={resolvedPlaceholder}
        disabled={disabled}
        required={required}
        readOnly={readOnly}
        aria-label={ariaLabel}
        aria-invalid={showError ? true : undefined}
        aria-describedby={describedBy}
        data-custd-region={normalizedRegion ?? undefined}
        onChange={handleChange}
        onBlur={handleBlur}
      />
      {showHint && (
        <p id={hintId} data-custd-field-hint="" data-custd-muted="">
          {resolvedHint}
        </p>
      )}
      {showError && (
        <p id={errorId} role="alert" data-custd-field-error="">
          {error}
        </p>
      )}
    </div>
  );
}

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
export function EmailInput({
  value,
  defaultValue = "",
  onChange,
  onBlur,
  label,
  hint,
  error,
  id,
  name,
  placeholder,
  disabled,
  required,
  readOnly,
  autoComplete = "email",
  className,
  inputClassName,
  inputRef,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
}: EmailInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const internalRef = useRef<HTMLInputElement | null>(null);
  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const currentValue = isControlled ? value : uncontrolledValue;

  const showError = hasRenderableContent(error);
  const showHint = hasRenderableContent(hint);
  const describedBy = joinDescribedBy(showError ? errorId : undefined, showHint ? hintId : undefined, ariaDescribedBy);

  const commitValue = useCallback(
    (nextValue: string) => {
      if (!isControlled) {
        setUncontrolledValue(nextValue);
      }
      if (internalRef.current && internalRef.current.value !== nextValue) {
        internalRef.current.value = nextValue;
      }
      onChange?.(nextValue);
    },
    [isControlled, onChange],
  );

  const applyNormalization = useCallback(
    (rawValue: string) => {
      if (disabled || readOnly) return;
      const normalized = normalizeEmailInput(rawValue);
      if (normalized !== rawValue) {
        commitValue(normalized);
      }
    },
    [commitValue, disabled, readOnly],
  );

  useFormSubmitNormalization(internalRef, applyNormalization);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    commitValue(event.target.value);
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    applyNormalization(event.target.value);
    onBlur?.(event);
  }

  function setRefs(element: HTMLInputElement | null) {
    internalRef.current = element;
    assignRef(inputRef, element);
  }

  return (
    <div className={className} data-custd-field="" data-custd-email-input="">
      {hasRenderableContent(label) && <label htmlFor={inputId}>{label}</label>}
      <input
        ref={setRefs}
        id={inputId}
        name={name}
        type="email"
        inputMode="email"
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        className={inputClassName}
        value={currentValue}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        readOnly={readOnly}
        aria-label={ariaLabel}
        aria-invalid={showError ? true : undefined}
        aria-describedby={describedBy}
        onChange={handleChange}
        onBlur={handleBlur}
      />
      {showHint && (
        <p id={hintId} data-custd-field-hint="" data-custd-muted="">
          {hint}
        </p>
      )}
      {showError && (
        <p id={errorId} role="alert" data-custd-field-error="">
          {error}
        </p>
      )}
    </div>
  );
}
