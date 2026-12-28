import { useEffect, useMemo, useState } from "react";
import { AppEndpointError, type AppEndpointOptions, fetchAppJson, formatComponentError } from "./app-endpoint.js";

export type CustdBillingPlan = {
  id?: string;
  planKey: string;
  name: string;
  monthlyPriceCents?: number;
  currency?: string;
  trialDays?: number;
  gracePeriodDays?: number;
  failedPaymentAction?: string;
  features: string[];
  limits: Record<string, number>;
};

export type CustdBillingSubscriptionStatus = "active" | "trialing" | "past_due" | "grace" | "canceled" | (string & {});

export type CustdBillingSubscription = {
  id?: string;
  organisationId?: string;
  planKey: string;
  status: CustdBillingSubscriptionStatus;
  trialEndsAt?: string | null;
  graceEndsAt?: string | null;
  currentPeriodEnd?: string | null;
};

export type CustdBillingUsageMetric = {
  key: string;
  label?: string;
  used: number;
  limit?: number;
  unit?: string;
};

export type CustdBillingPlanData = {
  plan?: CustdBillingPlan;
  subscription: CustdBillingSubscription;
  usage?: Record<string, number> | CustdBillingUsageMetric[];
};

/** Loads the organisation's plan. Null means it has none: an app without paid plans answers 404. */
export function createBillingPlanFetcher(
  endpoint = "/api/custd/billing/plan",
  options?: AppEndpointOptions,
): () => Promise<CustdBillingPlanData | null> {
  return async () => {
    try {
      return await fetchAppJson<CustdBillingPlanData>(endpoint, { method: "GET" }, options);
    } catch (error) {
      if (error instanceof AppEndpointError && error.status === 404) return null;
      throw error;
    }
  };
}

export type CustdBillingPlanScreenProps = {
  data?: CustdBillingPlanData;
  loadPlan?: () => Promise<CustdBillingPlanData | null>;
  endpoint?: string;
  endpointOptions?: AppEndpointOptions;
  /** Optional usage override when usage is queried separately from the plan endpoint. */
  usage?: Record<string, number> | CustdBillingUsageMetric[];
  limitLabels?: Record<string, string>;
  onUpgrade?: (currentPlanKey: string) => void | Promise<void>;
  onManageBilling?: () => void | Promise<void>;
  upgradeLabel?: string;
  manageLabel?: string;
  title?: string;
  className?: string;
};

function formatPrice(cents: number | undefined, currency = "USD"): string {
  if (cents === undefined) return "";
  if (cents === 0) return "Free";
  try {
    return `${new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100)} / month`;
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency} / month`;
  }
}

function humanizeKey(key: string): string {
  return key.replace(/[_-]/g, " ").replace(/\b\w/g, (char: string) => char.toUpperCase());
}

function normalizeUsageMetrics(
  plan: CustdBillingPlan | undefined,
  usage: Record<string, number> | CustdBillingUsageMetric[] | undefined,
  limitLabels?: Record<string, string>,
): CustdBillingUsageMetric[] {
  if (Array.isArray(usage)) {
    return usage.map((metric) => ({
      ...metric,
      label: metric.label ?? limitLabels?.[metric.key] ?? humanizeKey(metric.key),
      limit: metric.limit ?? plan?.limits[metric.key],
    }));
  }
  const usageMap = usage ?? {};
  const keys = new Set<string>([...Object.keys(plan?.limits ?? {}), ...Object.keys(usageMap)]);
  return [...keys].map((key) => ({
    key,
    label: limitLabels?.[key] ?? humanizeKey(key),
    used: usageMap[key] ?? 0,
    limit: plan?.limits[key],
  }));
}

function buildStatusNotice(
  subscription: CustdBillingSubscription,
  plan?: CustdBillingPlan,
): { tone: "status" | "warning" | "error"; message: string } | null {
  if (subscription.status === "trialing") {
    const ends = subscription.trialEndsAt ? ` until ${subscription.trialEndsAt}` : "";
    return { tone: "status", message: `Trial active${ends}. Upgrade anytime to keep uninterrupted access.` };
  }
  if (subscription.status === "past_due" || subscription.status === "grace") {
    const grace = subscription.graceEndsAt ? ` Grace period ends ${subscription.graceEndsAt}.` : "";
    const action = plan?.failedPaymentAction
      ? ` Action after grace: ${plan.failedPaymentAction.replace(/_/g, " ")}.`
      : "";
    return {
      tone: "error",
      message: `Payment failed — your subscription is in a grace period.${grace}${action} Update billing to avoid service interruption.`,
    };
  }
  if (subscription.status === "canceled") {
    return {
      tone: "warning",
      message: "Subscription is canceled. Upgrade or reactivate to restore full plan features.",
    };
  }
  return null;
}

export function CustdBillingPlanScreen({
  data: providedData,
  loadPlan,
  endpoint = "/api/custd/billing/plan",
  endpointOptions,
  usage: overrideUsage,
  limitLabels,
  onUpgrade,
  onManageBilling,
  upgradeLabel = "Upgrade plan",
  manageLabel = "Manage billing",
  title = "Plan & billing",
  className,
}: CustdBillingPlanScreenProps) {
  const defaultFetcher = useMemo(
    () => createBillingPlanFetcher(endpoint, endpointOptions),
    [endpoint, endpointOptions],
  );
  const [data, setData] = useState<CustdBillingPlanData | null>(providedData ?? null);
  const [loading, setLoading] = useState<boolean>(providedData === undefined);
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (providedData !== undefined) {
      setData(providedData);
      setLoading(false);
    }
  }, [providedData]);

  useEffect(() => {
    if (providedData !== undefined) return;
    let active = true;
    setLoading(true);
    setError(null);
    void (loadPlan ?? defaultFetcher)()
      .then((loaded) => {
        if (active) setData(loaded);
      })
      .catch((err) => {
        if (active) setError(formatComponentError(err, "Unable to load billing plan."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [providedData, loadPlan, defaultFetcher]);

  async function runAction(action: () => void | Promise<void>) {
    setActionBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(formatComponentError(err, "Unable to complete billing action."));
    } finally {
      setActionBusy(false);
    }
  }

  const metrics = useMemo(
    () => (data ? normalizeUsageMetrics(data.plan, overrideUsage ?? data.usage, limitLabels) : []),
    [data, overrideUsage, limitLabels],
  );

  const notice = data ? buildStatusNotice(data.subscription, data.plan) : null;
  const priceLabel = data?.plan ? formatPrice(data.plan.monthlyPriceCents, data.plan.currency) : "";

  return (
    <section className={className} data-custd-panel="" data-custd-billing-plan="" aria-busy={loading || undefined}>
      <header data-custd-header="">
        <h2>{title}</h2>
        {data && (
          <span
            data-custd-badge={
              data.subscription.status === "active"
                ? "success"
                : data.subscription.status === "past_due" || data.subscription.status === "grace"
                  ? "danger"
                  : "warning"
            }
          >
            {data.subscription.status}
          </span>
        )}
      </header>

      {error && (
        <p role="alert" data-custd-alert="error">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status" data-custd-loading="">
          Loading plan details…
        </p>
      ) : !data ? (
        <p data-custd-empty="">No subscription plan is configured for this organisation.</p>
      ) : (
        <div data-custd-stack="">
          {notice && (
            <p role={notice.tone === "error" ? "alert" : "status"} data-custd-alert={notice.tone}>
              {notice.message}
            </p>
          )}

          <div data-custd-plan-summary="">
            <div>
              <h3>{data.plan?.name ?? data.subscription.planKey}</h3>
              {priceLabel && <p data-custd-price="">{priceLabel}</p>}
              {data.subscription.currentPeriodEnd && (
                <p data-custd-muted="">Current billing period ends {data.subscription.currentPeriodEnd}</p>
              )}
            </div>
            <div data-custd-item-actions="">
              {onUpgrade && (
                <button
                  type="button"
                  data-custd-button="primary"
                  disabled={actionBusy}
                  onClick={() => void runAction(() => onUpgrade(data.subscription.planKey))}
                >
                  {upgradeLabel}
                </button>
              )}
              {onManageBilling && (
                <button
                  type="button"
                  data-custd-button="secondary"
                  disabled={actionBusy}
                  onClick={() => void runAction(onManageBilling)}
                >
                  {manageLabel}
                </button>
              )}
            </div>
          </div>

          {metrics.length > 0 && (
            <div data-custd-subsection="">
              <h3>Usage & limits</h3>
              <ul data-custd-list="">
                {metrics.map((metric) => {
                  const limit = metric.limit;
                  const ratio = limit && limit > 0 ? Math.min(100, Math.round((metric.used / limit) * 100)) : 0;
                  const tone = limit && metric.used >= limit ? "danger" : ratio >= 80 ? "warning" : "normal";
                  const label = metric.label ?? metric.key;
                  const unitSuffix = metric.unit ? ` ${metric.unit}` : "";
                  return (
                    <li key={metric.key} data-custd-usage-item="">
                      <div data-custd-usage-row="">
                        <span>{label}</span>
                        <span>
                          {metric.used}
                          {limit !== undefined ? ` / ${limit}` : ""}
                          {unitSuffix}
                        </span>
                      </div>
                      {limit !== undefined && limit > 0 && (
                        <div
                          role="progressbar"
                          aria-label={`${label} usage`}
                          aria-valuemin={0}
                          aria-valuemax={limit}
                          aria-valuenow={metric.used}
                          data-custd-progress=""
                          data-tone={tone}
                        >
                          <div data-custd-progress-fill="" style={{ width: `${ratio}%` }} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {data.plan && data.plan.features.length > 0 && (
            <div data-custd-subsection="">
              <h3>Included features</h3>
              <ul data-custd-feature-list="">
                {data.plan.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
