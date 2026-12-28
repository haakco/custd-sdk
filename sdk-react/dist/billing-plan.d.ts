import { type AppEndpointOptions } from "./app-endpoint.js";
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
export declare function createBillingPlanFetcher(endpoint?: string, options?: AppEndpointOptions): () => Promise<CustdBillingPlanData | null>;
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
export declare function CustdBillingPlanScreen({ data: providedData, loadPlan, endpoint, endpointOptions, usage: overrideUsage, limitLabels, onUpgrade, onManageBilling, upgradeLabel, manageLabel, title, className, }: CustdBillingPlanScreenProps): import("react").JSX.Element;
