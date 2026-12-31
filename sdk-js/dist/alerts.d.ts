import { type ApiRequester, type RequestOptions } from "./request.js";
/** Active alert list response. */
export type ActiveAlertList = {
    alerts: ActiveAlert[];
};
/** Active alert response. */
export type ActiveAlert = {
    ruleUuid: string;
    ruleName: string;
    severity: AlertSeverity;
    sourceType: AlertSourceType;
    conditionType: AlertConditionType;
    seriesFingerprint: string;
    labels: Record<string, string>;
    state: ActiveAlertState;
    lastEvaluatedAt: string;
    firingSince?: string;
    lastBaselineValue?: number;
    lastDataAt?: string;
    lastNotifiedAt?: string;
    lastValue?: number;
    pendingSince?: string;
};
/** Active alert response condition type. */
export type AlertConditionType = "threshold" | "rate_of_change" | "no_data";
/** Active alert response severity. */
export type AlertSeverity = "info" | "warning" | "critical";
/** Active alert response source type. */
export type AlertSourceType = "metric" | "log";
/** Active alert response state. */
export type ActiveAlertState = "pending" | "firing" | "no_data";
/** Alert event response. */
export type AlertEvent = {
    uuid: string;
    ruleUuid: string;
    ruleName: string;
    seriesFingerprint: string;
    labels: Record<string, string>;
    fromState: AlertState;
    toState: AlertState;
    occurredAt: string;
    baselineValue?: number;
    batchUuid?: string;
    observedValue?: number;
    suppressedBy?: AlertSuppressionKind;
};
/** Alert event response from state. */
export type AlertState = "ok" | "pending" | "firing" | "no_data";
/** Alert event response suppressed by. */
export type AlertSuppressionKind = "quiet_time" | "silence";
/** Alert history response. */
export type AlertHistory = {
    events: AlertEvent[];
    total: number;
    limit: number;
    offset: number;
};
/** Condition config dto. */
export type AlertConditionConfig = {
    /** At least 0. */
    baselineOffsetSeconds?: number;
    deltaMode?: AlertDeltaMode;
    /** At least 0. */
    noDataAfterSeconds?: number;
    operator?: AlertConditionOperator;
    threshold?: number;
    zeroBaselineBehavior?: AlertZeroBaselineBehavior;
};
/** Condition config dto delta mode. */
export type AlertDeltaMode = "absolute" | "percent";
/** Condition config dto operator. */
export type AlertConditionOperator = "gt" | "gte" | "lt" | "lte" | "eq" | "neq";
/** Condition config dto zero baseline behavior. */
export type AlertZeroBaselineBehavior = "skip" | "fire_on_nonzero";
/** Create quiet time request. */
export type CreateAlertQuietTimeRequest = {
    /** 1 to 200 characters. */
    name: string;
    /** IANA timezone name, e.g. Africa/Johannesburg. 1 to 128 characters. */
    timezone: string;
    /** Days of week: 0=Sunday through 6=Saturday. At least 1 item. */
    daysOfWeek: number[];
    /** 0 to 1439. */
    startMinute: number;
    /** 0 to 1439. */
    endMinute: number;
    enabled?: boolean;
    matchLabels?: Record<string, string>;
};
/** Create rule request. */
export type CreateAlertRuleRequest = {
    /** 1 to 200 characters. */
    name: string;
    sourceType: AlertSourceType;
    conditionType: AlertConditionType;
    severity: AlertSeverity;
    queryConfig: AlertQueryConfig;
    conditionConfig: AlertConditionConfig;
    /** 10 to 86400. */
    evalIntervalSeconds: number;
    /** 10 to 604800. */
    windowSeconds: number;
    /** At most 2000 characters. */
    description?: string;
    enabled?: boolean;
    /** 0 to 604800. */
    forDurationSeconds?: number;
    /** At most 5 items. */
    groupByLabels?: string[];
    /** 0 to 86400. */
    groupIntervalSeconds?: number;
    /** 0 to 3600. */
    groupWaitSeconds?: number;
    /** At most 20 items. */
    quietTimeUuids?: string[];
    /** 0 to 604800. */
    repeatIntervalSeconds?: number;
    sendRecovery?: boolean;
};
/** Create silence request. */
export type CreateAlertSilenceRequest = {
    startsAt: string;
    endsAt: string;
    /** 1 to 500 characters. */
    reason: string;
    matchLabels?: Record<string, string>;
    ruleUuid?: string;
};
/** Dry run response. */
export type AlertDryRunResult = {
    evaluatedAt: string;
    series: AlertDryRunSeries[];
};
/** Dry run series response. */
export type AlertDryRunSeries = {
    seriesFingerprint: string;
    labels: Record<string, string>;
    hasData: boolean;
    insufficientBaseline: boolean;
    violated: boolean;
    wouldState: AlertState;
    baselineValue?: number;
    computedDelta?: number;
    observedValue?: number;
    samples?: string[];
    suppressedBy?: AlertSuppressionKind;
};
/** Label filter dto. */
export type AlertLabelFilter = {
    /** At most 128 characters. */
    label: string;
    /** At most 1024 characters. */
    value: string;
};
/** Query config dto. */
export type AlertQueryConfig = {
    aggregate?: AlertMetricAggregate;
    /** At most 500 characters. */
    contains?: string;
    /** At most 10 items. */
    filters?: AlertLabelFilter[];
    /** Evaluate matching logs in logs per minute instead of raw count. */
    logRate?: boolean;
    /** At most 256 characters. */
    metric?: string;
    /** At most 256 characters. */
    route?: string;
    /** At most 128 characters. */
    serviceName?: string;
    /** At most 64 characters. */
    severity?: string;
    /** At least 0. */
    stepSeconds?: number;
};
/** Query config dto aggregate. */
export type AlertMetricAggregate = "avg" | "min" | "max" | "sum" | "rate" | "last";
/** Quiet time list response. */
export type AlertQuietTimeList = {
    quietTimes: AlertQuietTime[];
};
/** Quiet time response. */
export type AlertQuietTime = {
    uuid: string;
    name: string;
    timezone: string;
    daysOfWeek: number[];
    startMinute: number;
    endMinute: number;
    matchLabels: Record<string, string>;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
};
/** Rule list response. */
export type AlertRuleList = {
    rules: AlertRule[];
};
/** Rule response. */
export type AlertRule = {
    uuid: string;
    name: string;
    description: string;
    enabled: boolean;
    sourceType: AlertSourceType;
    conditionType: AlertConditionType;
    severity: AlertSeverity;
    queryConfig: AlertQueryConfig;
    conditionConfig: AlertConditionConfig;
    evalIntervalSeconds: number;
    windowSeconds: number;
    forDurationSeconds: number;
    groupByLabels: string[];
    groupWaitSeconds: number;
    groupIntervalSeconds: number;
    repeatIntervalSeconds: number;
    sendRecovery: boolean;
    quietTimeUuids: string[];
    nextEvalAt: string;
    lastError: string;
    summary: AlertRuleSummary;
    createdAt: string;
    updatedAt: string;
    lastEvaluatedAt?: string;
};
/** Rule summary dto. */
export type AlertRuleSummary = {
    firingCount: number;
    pendingCount: number;
    noDataCount: number;
};
/** Silence list response. */
export type AlertSilenceList = {
    silences: AlertSilence[];
};
/** Silence response. */
export type AlertSilence = {
    uuid: string;
    matchLabels: Record<string, string>;
    startsAt: string;
    endsAt: string;
    reason: string;
    createdBy: string;
    createdAt: string;
    updatedAt: string;
    revokedAt?: string;
    ruleUuid?: string;
};
/** Update quiet time request. */
export type UpdateAlertQuietTimeRequest = {
    /** At least 1 item. */
    daysOfWeek?: number[];
    enabled?: boolean;
    /** 0 to 1439. */
    endMinute?: number;
    matchLabels?: Record<string, string>;
    /** 1 to 200 characters. */
    name?: string;
    /** 0 to 1439. */
    startMinute?: number;
    /** 1 to 128 characters. */
    timezone?: string;
};
/** Update rule request. */
export type UpdateAlertRuleRequest = {
    conditionConfig?: AlertConditionConfig;
    conditionType?: AlertConditionType;
    /** At most 2000 characters. */
    description?: string;
    enabled?: boolean;
    /** 10 to 86400. */
    evalIntervalSeconds?: number;
    /** 0 to 604800. */
    forDurationSeconds?: number;
    /** At most 5 items. */
    groupByLabels?: string[];
    /** 0 to 86400. */
    groupIntervalSeconds?: number;
    /** 0 to 3600. */
    groupWaitSeconds?: number;
    /** 1 to 200 characters. */
    name?: string;
    queryConfig?: AlertQueryConfig;
    /** At most 20 items. */
    quietTimeUuids?: string[];
    /** 0 to 604800. */
    repeatIntervalSeconds?: number;
    sendRecovery?: boolean;
    severity?: AlertSeverity;
    sourceType?: AlertSourceType;
    /** 10 to 604800. */
    windowSeconds?: number;
};
/** What `listActiveAlerts` asks for. */
export type ListActiveAlertsQuery = {
    /** Filter active alerts to a single rule UUID. */
    ruleUuid?: string;
    /** Filter by active alert state. */
    state?: ActiveAlertState;
};
/** What `listAlertHistory` asks for. */
export type ListAlertHistoryQuery = {
    /** Filter transition events to a single rule UUID. */
    ruleUuid?: string;
    /** Filter by resulting state. */
    state?: AlertState;
    /** Return only suppressed alert events. */
    suppressedOnly?: boolean;
    /** Lower inclusive RFC 3339 bound on occurredAt. */
    from?: string;
    /** Upper inclusive RFC 3339 bound on occurredAt. */
    to?: string;
    /** Page size (default 50, max 200). */
    limit?: number;
    /** Zero-based pagination offset. */
    offset?: number;
};
/** Metric and log alert rules, active alerts, transition history, quiet times and silences. */
export declare class AlertsClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List currently pending, firing, or no_data alerts. */
    listActiveAlerts(query?: ListActiveAlertsQuery, options?: RequestOptions): Promise<ActiveAlertList>;
    /** List paginated alert state transition history. */
    listAlertHistory(query?: ListAlertHistoryQuery, options?: RequestOptions): Promise<AlertHistory>;
    /** Create a recurring IANA-timezone quiet time. */
    createAlertQuietTime(body: CreateAlertQuietTimeRequest, options?: RequestOptions): Promise<AlertQuietTime>;
    /** List recurring notification quiet times. */
    listAlertQuietTimes(options?: RequestOptions): Promise<AlertQuietTimeList>;
    /** Get one recurring quiet time. */
    getAlertQuietTime(uuid: string, options?: RequestOptions): Promise<AlertQuietTime>;
    /** Update a recurring quiet time. */
    updateAlertQuietTime(uuid: string, body: UpdateAlertQuietTimeRequest, options?: RequestOptions): Promise<AlertQuietTime>;
    /** Soft-delete a recurring quiet time. */
    deleteAlertQuietTime(uuid: string, options?: RequestOptions): Promise<void>;
    /** Create a metric or log alert rule. */
    createAlertRule(body: CreateAlertRuleRequest, options?: RequestOptions): Promise<AlertRule>;
    /** List alert rules with active summary counts. */
    listAlertRules(options?: RequestOptions): Promise<AlertRuleList>;
    /** Dry-run an unsaved alert rule payload. */
    evaluateAlertRule(body: CreateAlertRuleRequest, options?: RequestOptions): Promise<AlertDryRunResult>;
    /** Get one alert rule. */
    getAlertRule(uuid: string, options?: RequestOptions): Promise<AlertRule>;
    /** Update an alert rule. */
    updateAlertRule(uuid: string, body: UpdateAlertRuleRequest, options?: RequestOptions): Promise<AlertRule>;
    /** Soft-delete an alert rule. */
    deleteAlertRule(uuid: string, options?: RequestOptions): Promise<void>;
    /** Dry-run a saved alert rule without mutating state or notifying. */
    testAlertRule(uuid: string, options?: RequestOptions): Promise<AlertDryRunResult>;
    /** Create a one-off timed alert silence. */
    createAlertSilence(body: CreateAlertSilenceRequest, options?: RequestOptions): Promise<AlertSilence>;
    /**
     * List one-off alert silences.
     * @param activeOnly Return only currently active non-revoked silences.
     */
    listAlertSilences(activeOnly?: boolean, options?: RequestOptions): Promise<AlertSilenceList>;
    /** Get one alert silence. */
    getAlertSilence(uuid: string, options?: RequestOptions): Promise<AlertSilence>;
    /** Revoke an active alert silence. */
    revokeAlertSilence(uuid: string, options?: RequestOptions): Promise<void>;
}
