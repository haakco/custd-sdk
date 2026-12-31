import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { getReportingViewState, } from "@haakco/custd-sdk";
import { useQuery, } from "@tanstack/react-query";
export function getCustdReportingViewState(query) {
    return getReportingViewState(toReportingQueryState(query));
}
export function useCustdReportingViewState(query) {
    return getCustdReportingViewState(query);
}
export function useCustdReportingQuery(options) {
    const query = useQuery(options);
    return { ...query, view: useCustdReportingViewState(query) };
}
const DEFAULT_LABELS = {
    loading: "Loading report…",
    error: "Report unavailable right now.",
    unavailable: "Reporting is unavailable.",
    empty: "No data for this period.",
    stale: "Showing older data.",
    partial: "Some report data is still being prepared.",
    stale_partial: "Showing older, incomplete data.",
    ready: "",
};
export function getCustdReportingDisplayState(view) {
    if (view.phase === "loading")
        return "loading";
    if (view.phase === "error")
        return "error";
    return view.dataState;
}
export function CustdReportingState({ view, children, onRetry, retryLabel = "Try again", labels, renderState, className, }) {
    const state = getCustdReportingDisplayState(view);
    const data = view.data;
    const message = renderState ? renderState(state, view) : (labels?.[state] ?? DEFAULT_LABELS[state]);
    const showData = data !== undefined && state !== "empty" && state !== "unavailable";
    const content = showData ? renderReportingContent(children, data) : null;
    const retry = view.retryable && onRetry ? (_jsx("button", { type: "button", "data-custd-reporting-action": "retry", onClick: () => void onRetry(), children: retryLabel })) : null;
    const feedback = state === "ready" && message === "" && retry === null ? null : (_jsxs("div", { role: state === "error" ? "alert" : "status", "aria-live": state === "error" ? "assertive" : "polite", "data-custd-reporting-feedback": state, children: [typeof message === "string" ? message !== "" ? _jsx("p", { children: message }) : null : message, retry] }));
    return (_jsxs("div", { className: className, "data-custd-reporting-state": state, "aria-busy": state === "loading" ? true : undefined, children: [feedback, content] }));
}
function toReportingQueryState(query) {
    if (query.status === "pending" || query.isFetching) {
        return { status: "loading", data: query.data };
    }
    if (query.status === "error") {
        return { status: "error", error: query.error, data: query.data };
    }
    return { status: "success", data: query.data };
}
function renderReportingContent(children, data) {
    return typeof children === "function" ? children(data) : children;
}
export { installReactNativeErrorCapture, MobileErrorCaptureClient, } from "@haakco/custd-sdk";
export { CustdAccountMenu, currentAppProfileIdentity, } from "./account-menu.js";
export { CustdAccountMenuItem } from "./account-menu-item.js";
export { CUSTD_CHANNEL_STATUSES, useChannel, } from "./app-channel.js";
export { fetchAppJson, } from "./app-endpoint.js";
export { appHostingUsageQueryKeys, useAppHostingUsage, useAppHostingUsageLive } from "./app-hosting-usage.js";
export { ArrivalHistogram, } from "./arrival-histogram.js";
export { CustdBillingPlanScreen, createBillingPlanFetcher, } from "./billing-plan.js";
export { ContactStatusBadges, PrimaryBadge, VerifiedBadge, } from "./contact-badges.js";
export { EmailInput, PhoneInput, } from "./contact-inputs.js";
export { CUSTD_CONTACT_BADGE_LABELS, CUSTD_CONTACT_VERIFICATION_METHODS, CUSTD_CONTACT_VERIFICATION_STATUSES, CUSTD_PHONE_NORMALIZATION_STATUSES, formatPhoneGuidance, formatPhonePlaceholder, getPhoneRegionMetadata, normalizeEmailInput, normalizePhoneInput, normalizeRegionCode, resolveContactVerificationStatus, stripInvisibleFormatChars, } from "./contact-points.js";
export { ConvergenceStory } from "./convergence-story.js";
export { CustdCsvImporter, createCsvImportHandlers, } from "./csv-importer.js";
export { CUSTD_CURRENT_APP_PROFILE_QUERY_KEY, useCurrentAppProfile, } from "./current-app-profile.js";
export { CUSTD_DEFAULT_API_KEY_SCOPES, CUSTD_DEFAULT_WEBHOOK_EVENTS, CustdApiKeyManager, CustdAuditLogViewer, CustdWebhookManager, createApiKeyHandlers, createAuditLogFetcher, createWebhookHandlers, } from "./developer-tools.js";
export { ForecastChart } from "./forecast-chart.js";
export { CUSTD_HOSTED_APP_LOADING, CustdHostedAppProvider, useCustdHostedApp, useOptionalCustdHostedApp, } from "./hosted-app.js";
export { machineAccessQueryKeys, useEffectiveMachineAccess, useMachineAccess, useMachineAccessOverride, useUpdateMachineAccess, useUpdateMachineAccessOverride, } from "./machine-access.js";
export { MeasureNextPanel, } from "./measure-next-panel.js";
export { ModelCalculator, } from "./model-calculator.js";
export { downloadSummaryCsv } from "./model-csv.js";
export { ModelEditor } from "./model-editor.js";
export { formatModelNumber, formatModelValue, isValidModelQuantityName, normalizeModelQuantityName, parseModelValue, } from "./model-shorthand.js";
export { CUSTD_DEFAULT_NOTIFICATION_CHANNELS, CustdNotificationInbox, CustdNotificationPreferences, createNotificationInboxHandlers, createNotificationPreferencesHandlers, } from "./notifications.js";
export { QuantityHistogram, } from "./quantity-histogram.js";
export { SafeMarkdown } from "./safe-markdown.js";
export { rankSensitivityInputs, SensitivityView, } from "./sensitivity-view.js";
export { CustdSessionProvider, useCustdSession, useOptionalCustdSession, } from "./session.js";
export { SiteLighthousePanel } from "./site-lighthouse-panel.js";
export { SiteStatusPageView } from "./site-status-page.js";
export { SiteUptimePanel } from "./site-uptime-panel.js";
export { CUSTD_DEFAULT_ADMIN_ROLE, CUSTD_DEFAULT_TEAM_ROLES, CustdOrgSwitcher, CustdTeamManager, createOrganisationsFetcher, createTeamHandlers, } from "./teams.js";
export { telemetryRuntimeHealthQueryKey, useTelemetryRuntimeHealth } from "./telemetry-runtime-health.js";
export { telemetrySystemUsageQueryKeys, useTelemetrySystemLive, useTelemetrySystemUsage, } from "./telemetry-system-usage.js";
export { DailyUptimeChart, UptimeResponseChart, } from "./uptime-charts.js";
export { CUSTD_CONTACT_POINTS_QUERY_KEY, useContactPoints, } from "./use-contact-points.js";
