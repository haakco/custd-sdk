import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { CUSTD_CONTACT_BADGE_LABELS, resolveContactVerificationStatus, } from "./contact-points.js";
/**
 * Semantic verification badge rendering `Verified`, `Unverified`, or `Pending verification`
 * with `data-custd-badge="verified|unverified|pending"` for themeable styling.
 */
export function VerifiedBadge({ status, verified, pending, labels, className, ...rest }) {
    const resolvedStatus = resolveContactVerificationStatus({ status, verified, pending });
    const text = labels?.[resolvedStatus] ?? CUSTD_CONTACT_BADGE_LABELS[resolvedStatus];
    return (_jsx("span", { ...rest, className: className, "data-custd-badge": resolvedStatus, children: text }));
}
/** Semantic primary-contact badge rendering `Primary` with `data-custd-badge="primary"`. */
export function PrimaryBadge({ isPrimary = true, label = CUSTD_CONTACT_BADGE_LABELS.primary, className, ...rest }) {
    if (!isPrimary)
        return null;
    return (_jsx("span", { ...rest, className: className, "data-custd-badge": "primary", children: label }));
}
/**
 * Composed semantic status badges for a contact point (optional `Primary` badge plus verification badge).
 * Uses `data-custd-badge-group` and `data-custd-badge="verified|unverified|pending|primary"` styling hooks
 * with zero hard-coded colors.
 */
export function ContactStatusBadges({ contact, status, verified, pending, isPrimary, labels, className, ...rest }) {
    const showPrimary = isPrimary ?? contact?.isPrimary ?? false;
    const resolvedStatus = resolveContactVerificationStatus({
        status,
        verified: verified ?? contact?.verified,
        pending: pending ?? contact?.pendingVerification,
    });
    return (_jsxs("span", { ...rest, className: className, "data-custd-badge-group": "", children: [_jsx(PrimaryBadge, { isPrimary: showPrimary, label: labels?.primary }), _jsx(VerifiedBadge, { status: resolvedStatus, labels: labels })] }));
}
