import type { HTMLAttributes } from "react";
import {
  type ContactVerificationStatus,
  CUSTD_CONTACT_BADGE_LABELS,
  resolveContactVerificationStatus,
} from "./contact-points.js";

export type VerifiedBadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** Explicit verification state. When omitted, derived from `verified` and `pending`. */
  status?: ContactVerificationStatus;
  /** Shorthand boolean for verified status when `status` is omitted. */
  verified?: boolean;
  /** Shorthand boolean for pending verification when `verified` is not true. */
  pending?: boolean;
  /** Optional custom labels for `verified`, `unverified`, and `pending`. */
  labels?: Partial<Record<ContactVerificationStatus, string>>;
};

/**
 * Semantic verification badge rendering `Verified`, `Unverified`, or `Pending verification`
 * with `data-custd-badge="verified|unverified|pending"` for themeable styling.
 */
export function VerifiedBadge({ status, verified, pending, labels, className, ...rest }: VerifiedBadgeProps) {
  const resolvedStatus = resolveContactVerificationStatus({ status, verified, pending });
  const text = labels?.[resolvedStatus] ?? CUSTD_CONTACT_BADGE_LABELS[resolvedStatus];

  return (
    <span {...rest} className={className} data-custd-badge={resolvedStatus}>
      {text}
    </span>
  );
}

export type PrimaryBadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** Renders nothing when explicitly `false`. Defaults to `true`. */
  isPrimary?: boolean;
  /** Custom accessible label. Defaults to `"Primary"`. */
  label?: string;
};

/** Semantic primary-contact badge rendering `Primary` with `data-custd-badge="primary"`. */
export function PrimaryBadge({
  isPrimary = true,
  label = CUSTD_CONTACT_BADGE_LABELS.primary,
  className,
  ...rest
}: PrimaryBadgeProps) {
  if (!isPrimary) return null;

  return (
    <span {...rest} className={className} data-custd-badge="primary">
      {label}
    </span>
  );
}

export type ContactStatusBadgeSubject = {
  isPrimary?: boolean;
  verified?: boolean;
  pendingVerification?: boolean;
};

export type ContactStatusBadgesProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** Contact point (email or phone) whose primary and verification badges should be displayed. */
  contact?: ContactStatusBadgeSubject;
  /** Explicit verification state override. */
  status?: ContactVerificationStatus;
  /** Verified flag override. */
  verified?: boolean;
  /** Pending verification flag override. */
  pending?: boolean;
  /** Primary flag override. */
  isPrimary?: boolean;
  /** Optional label overrides for `verified`, `unverified`, `pending`, and `primary`. */
  labels?: Partial<Record<ContactVerificationStatus | "primary", string>>;
};

/**
 * Composed semantic status badges for a contact point (optional `Primary` badge plus verification badge).
 * Uses `data-custd-badge-group` and `data-custd-badge="verified|unverified|pending|primary"` styling hooks
 * with zero hard-coded colors.
 */
export function ContactStatusBadges({
  contact,
  status,
  verified,
  pending,
  isPrimary,
  labels,
  className,
  ...rest
}: ContactStatusBadgesProps) {
  const showPrimary = isPrimary ?? contact?.isPrimary ?? false;
  const resolvedStatus = resolveContactVerificationStatus({
    status,
    verified: verified ?? contact?.verified,
    pending: pending ?? contact?.pendingVerification,
  });

  return (
    <span {...rest} className={className} data-custd-badge-group="">
      <PrimaryBadge isPrimary={showPrimary} label={labels?.primary} />
      <VerifiedBadge status={resolvedStatus} labels={labels} />
    </span>
  );
}
