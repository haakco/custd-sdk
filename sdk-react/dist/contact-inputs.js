import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useRef, useState, } from "react";
import { formatPhoneGuidance, formatPhonePlaceholder, normalizeEmailInput, normalizePhoneInput, normalizeRegionCode, } from "./contact-points.js";
function assignRef(ref, value) {
    if (!ref)
        return;
    if (typeof ref === "function") {
        ref(value);
    }
    else {
        ref.current = value;
    }
}
function hasRenderableContent(node) {
    if (node === undefined || node === null || typeof node === "boolean")
        return false;
    if (typeof node === "string")
        return node.trim() !== "";
    return true;
}
function joinDescribedBy(...ids) {
    const tokens = ids
        .flatMap((id) => (id ? id.trim().split(/\s+/) : []))
        .filter((token, index, list) => token !== "" && list.indexOf(token) === index);
    return tokens.length > 0 ? tokens.join(" ") : undefined;
}
function useFormSubmitNormalization(inputRef, normalizeCurrentValue) {
    const callbackRef = useRef(normalizeCurrentValue);
    callbackRef.current = normalizeCurrentValue;
    useEffect(() => {
        const input = inputRef.current;
        const form = input?.form;
        if (!input || !form)
            return;
        const onFormSubmit = () => {
            callbackRef.current(input.value);
        };
        form.addEventListener("submit", onFormSubmit, { capture: true });
        return () => {
            form.removeEventListener("submit", onFormSubmit, { capture: true });
        };
    }, [inputRef]);
}
/**
 * Region-aware, accessible phone input primitive.
 *
 * Guides users on international (`+...`) and national formatting for `defaultRegion`, associates `<label>`,
 * hint, and error text via `htmlFor` and `aria-describedby`, and normalizes clean phone values without
 * external runtime dependencies.
 */
export function PhoneInput({ defaultRegion, value, defaultValue = "", onChange, onBlur, label, hint, error, id, name, placeholder, disabled, required, readOnly, autoComplete = "tel", normalizeOnBlur = true, className, inputClassName, inputRef, "aria-label": ariaLabel, "aria-describedby": ariaDescribedBy, }) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;
    const internalRef = useRef(null);
    const isControlled = value !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
    const currentValue = isControlled ? value : uncontrolledValue;
    const normalizedRegion = normalizeRegionCode(defaultRegion);
    const resolvedHint = hint === undefined ? formatPhoneGuidance(defaultRegion) : hint;
    const resolvedPlaceholder = placeholder ?? formatPhonePlaceholder(defaultRegion);
    const showError = hasRenderableContent(error);
    const showHint = hasRenderableContent(resolvedHint);
    const describedBy = joinDescribedBy(showError ? errorId : undefined, showHint ? hintId : undefined, ariaDescribedBy);
    const commitValue = useCallback((nextValue, normalized) => {
        if (!isControlled) {
            setUncontrolledValue(nextValue);
        }
        if (internalRef.current && internalRef.current.value !== nextValue) {
            internalRef.current.value = nextValue;
        }
        onChange?.(nextValue, normalized);
    }, [isControlled, onChange]);
    const applyNormalization = useCallback((rawValue) => {
        if (!normalizeOnBlur || disabled || readOnly)
            return;
        const normalized = normalizePhoneInput(rawValue, defaultRegion);
        const nextValue = normalized.e164 ?? normalized.cleaned;
        if (nextValue !== rawValue) {
            commitValue(nextValue, normalized);
        }
    }, [commitValue, defaultRegion, disabled, normalizeOnBlur, readOnly]);
    useFormSubmitNormalization(internalRef, applyNormalization);
    function handleChange(event) {
        const nextValue = event.target.value;
        commitValue(nextValue, normalizePhoneInput(nextValue, defaultRegion));
    }
    function handleBlur(event) {
        applyNormalization(event.target.value);
        onBlur?.(event);
    }
    function setRefs(element) {
        internalRef.current = element;
        assignRef(inputRef, element);
    }
    return (_jsxs("div", { className: className, "data-custd-field": "", "data-custd-phone-input": "", "data-custd-region": normalizedRegion ?? undefined, children: [hasRenderableContent(label) && _jsx("label", { htmlFor: inputId, children: label }), _jsx("input", { ref: setRefs, id: inputId, name: name, type: "tel", inputMode: "tel", autoComplete: autoComplete, className: inputClassName, value: currentValue, placeholder: resolvedPlaceholder, disabled: disabled, required: required, readOnly: readOnly, "aria-label": ariaLabel, "aria-invalid": showError ? true : undefined, "aria-describedby": describedBy, "data-custd-region": normalizedRegion ?? undefined, onChange: handleChange, onBlur: handleBlur }), showHint && (_jsx("p", { id: hintId, "data-custd-field-hint": "", "data-custd-muted": "", children: resolvedHint })), showError && (_jsx("p", { id: errorId, role: "alert", "data-custd-field-error": "", children: error }))] }));
}
/**
 * Accessible email input primitive that trims surrounding whitespace and strips invisible Unicode
 * formatting characters (`Cf`) on blur and enclosing form submit.
 */
export function EmailInput({ value, defaultValue = "", onChange, onBlur, label, hint, error, id, name, placeholder, disabled, required, readOnly, autoComplete = "email", className, inputClassName, inputRef, "aria-label": ariaLabel, "aria-describedby": ariaDescribedBy, }) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;
    const internalRef = useRef(null);
    const isControlled = value !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
    const currentValue = isControlled ? value : uncontrolledValue;
    const showError = hasRenderableContent(error);
    const showHint = hasRenderableContent(hint);
    const describedBy = joinDescribedBy(showError ? errorId : undefined, showHint ? hintId : undefined, ariaDescribedBy);
    const commitValue = useCallback((nextValue) => {
        if (!isControlled) {
            setUncontrolledValue(nextValue);
        }
        if (internalRef.current && internalRef.current.value !== nextValue) {
            internalRef.current.value = nextValue;
        }
        onChange?.(nextValue);
    }, [isControlled, onChange]);
    const applyNormalization = useCallback((rawValue) => {
        if (disabled || readOnly)
            return;
        const normalized = normalizeEmailInput(rawValue);
        if (normalized !== rawValue) {
            commitValue(normalized);
        }
    }, [commitValue, disabled, readOnly]);
    useFormSubmitNormalization(internalRef, applyNormalization);
    function handleChange(event) {
        commitValue(event.target.value);
    }
    function handleBlur(event) {
        applyNormalization(event.target.value);
        onBlur?.(event);
    }
    function setRefs(element) {
        internalRef.current = element;
        assignRef(inputRef, element);
    }
    return (_jsxs("div", { className: className, "data-custd-field": "", "data-custd-email-input": "", children: [hasRenderableContent(label) && _jsx("label", { htmlFor: inputId, children: label }), _jsx("input", { ref: setRefs, id: inputId, name: name, type: "email", inputMode: "email", autoComplete: autoComplete, autoCapitalize: "none", spellCheck: false, className: inputClassName, value: currentValue, placeholder: placeholder, disabled: disabled, required: required, readOnly: readOnly, "aria-label": ariaLabel, "aria-invalid": showError ? true : undefined, "aria-describedby": describedBy, onChange: handleChange, onBlur: handleBlur }), showHint && (_jsx("p", { id: hintId, "data-custd-field-hint": "", "data-custd-muted": "", children: hint })), showError && (_jsx("p", { id: errorId, role: "alert", "data-custd-field-error": "", children: error }))] }));
}
