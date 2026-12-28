import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { AppEndpointError, fetchAppJson, formatComponentError } from "./app-endpoint.js";
/** Loads the organisation's plan. Null means it has none: an app without paid plans answers 404. */
export function createBillingPlanFetcher(endpoint = "/api/custd/billing/plan", options) {
    return async () => {
        try {
            return await fetchAppJson(endpoint, { method: "GET" }, options);
        }
        catch (error) {
            if (error instanceof AppEndpointError && error.status === 404)
                return null;
            throw error;
        }
    };
}
function formatPrice(cents, currency = "USD") {
    if (cents === undefined)
        return "";
    if (cents === 0)
        return "Free";
    try {
        return `${new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100)} / month`;
    }
    catch {
        return `${(cents / 100).toFixed(2)} ${currency} / month`;
    }
}
function humanizeKey(key) {
    return key.replace(/[_-]/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}
function normalizeUsageMetrics(plan, usage, limitLabels) {
    if (Array.isArray(usage)) {
        return usage.map((metric) => ({
            ...metric,
            label: metric.label ?? limitLabels?.[metric.key] ?? humanizeKey(metric.key),
            limit: metric.limit ?? plan?.limits[metric.key],
        }));
    }
    const usageMap = usage ?? {};
    const keys = new Set([...Object.keys(plan?.limits ?? {}), ...Object.keys(usageMap)]);
    return [...keys].map((key) => ({
        key,
        label: limitLabels?.[key] ?? humanizeKey(key),
        used: usageMap[key] ?? 0,
        limit: plan?.limits[key],
    }));
}
function buildStatusNotice(subscription, plan) {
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
export function CustdBillingPlanScreen({ data: providedData, loadPlan, endpoint = "/api/custd/billing/plan", endpointOptions, usage: overrideUsage, limitLabels, onUpgrade, onManageBilling, upgradeLabel = "Upgrade plan", manageLabel = "Manage billing", title = "Plan & billing", className, }) {
    const defaultFetcher = useMemo(() => createBillingPlanFetcher(endpoint, endpointOptions), [endpoint, endpointOptions]);
    const [data, setData] = useState(providedData ?? null);
    const [loading, setLoading] = useState(providedData === undefined);
    const [actionBusy, setActionBusy] = useState(false);
    const [error, setError] = useState(null);
    useEffect(() => {
        if (providedData !== undefined) {
            setData(providedData);
            setLoading(false);
        }
    }, [providedData]);
    useEffect(() => {
        if (providedData !== undefined)
            return;
        let active = true;
        setLoading(true);
        setError(null);
        void (loadPlan ?? defaultFetcher)()
            .then((loaded) => {
            if (active)
                setData(loaded);
        })
            .catch((err) => {
            if (active)
                setError(formatComponentError(err, "Unable to load billing plan."));
        })
            .finally(() => {
            if (active)
                setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [providedData, loadPlan, defaultFetcher]);
    async function runAction(action) {
        setActionBusy(true);
        setError(null);
        try {
            await action();
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to complete billing action."));
        }
        finally {
            setActionBusy(false);
        }
    }
    const metrics = useMemo(() => (data ? normalizeUsageMetrics(data.plan, overrideUsage ?? data.usage, limitLabels) : []), [data, overrideUsage, limitLabels]);
    const notice = data ? buildStatusNotice(data.subscription, data.plan) : null;
    const priceLabel = data?.plan ? formatPrice(data.plan.monthlyPriceCents, data.plan.currency) : "";
    return (_jsxs("section", { className: className, "data-custd-panel": "", "data-custd-billing-plan": "", "aria-busy": loading || undefined, children: [_jsxs("header", { "data-custd-header": "", children: [_jsx("h2", { children: title }), data && (_jsx("span", { "data-custd-badge": data.subscription.status === "active"
                            ? "success"
                            : data.subscription.status === "past_due" || data.subscription.status === "grace"
                                ? "danger"
                                : "warning", children: data.subscription.status }))] }), error && (_jsx("p", { role: "alert", "data-custd-alert": "error", children: error })), loading ? (_jsx("p", { role: "status", "data-custd-loading": "", children: "Loading plan details\u2026" })) : !data ? (_jsx("p", { "data-custd-empty": "", children: "No subscription plan is configured for this organisation." })) : (_jsxs("div", { "data-custd-stack": "", children: [notice && (_jsx("p", { role: notice.tone === "error" ? "alert" : "status", "data-custd-alert": notice.tone, children: notice.message })), _jsxs("div", { "data-custd-plan-summary": "", children: [_jsxs("div", { children: [_jsx("h3", { children: data.plan?.name ?? data.subscription.planKey }), priceLabel && _jsx("p", { "data-custd-price": "", children: priceLabel }), data.subscription.currentPeriodEnd && (_jsxs("p", { "data-custd-muted": "", children: ["Current billing period ends ", data.subscription.currentPeriodEnd] }))] }), _jsxs("div", { "data-custd-item-actions": "", children: [onUpgrade && (_jsx("button", { type: "button", "data-custd-button": "primary", disabled: actionBusy, onClick: () => void runAction(() => onUpgrade(data.subscription.planKey)), children: upgradeLabel })), onManageBilling && (_jsx("button", { type: "button", "data-custd-button": "secondary", disabled: actionBusy, onClick: () => void runAction(onManageBilling), children: manageLabel }))] })] }), metrics.length > 0 && (_jsxs("div", { "data-custd-subsection": "", children: [_jsx("h3", { children: "Usage & limits" }), _jsx("ul", { "data-custd-list": "", children: metrics.map((metric) => {
                                    const limit = metric.limit;
                                    const ratio = limit && limit > 0 ? Math.min(100, Math.round((metric.used / limit) * 100)) : 0;
                                    const tone = limit && metric.used >= limit ? "danger" : ratio >= 80 ? "warning" : "normal";
                                    const label = metric.label ?? metric.key;
                                    const unitSuffix = metric.unit ? ` ${metric.unit}` : "";
                                    return (_jsxs("li", { "data-custd-usage-item": "", children: [_jsxs("div", { "data-custd-usage-row": "", children: [_jsx("span", { children: label }), _jsxs("span", { children: [metric.used, limit !== undefined ? ` / ${limit}` : "", unitSuffix] })] }), limit !== undefined && limit > 0 && (_jsx("div", { role: "progressbar", "aria-label": `${label} usage`, "aria-valuemin": 0, "aria-valuemax": limit, "aria-valuenow": metric.used, "data-custd-progress": "", "data-tone": tone, children: _jsx("div", { "data-custd-progress-fill": "", style: { width: `${ratio}%` } }) }))] }, metric.key));
                                }) })] })), data.plan && data.plan.features.length > 0 && (_jsxs("div", { "data-custd-subsection": "", children: [_jsx("h3", { children: "Included features" }), _jsx("ul", { "data-custd-feature-list": "", children: data.plan.features.map((feature) => (_jsx("li", { children: feature }, feature))) })] }))] }))] }));
}
