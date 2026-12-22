export type SiteAIMode = "off" | "platform" | "own-key";
/** The AI provider that holds the key. Platform mode is always DeepSeek. */
export type SiteAIProvider = "deepseek" | "openai" | "anthropic" | "google" | "meta";
export type SiteAIUsagePeriod = "day" | "month" | "previous-month";
export type SiteAIProduct = "hosting" | "custd" | "cb" | "awthy";
/** Grant requires the version the tenant explicitly accepted. */
export type SiteAIConsentRequest = {
    action: "grant";
    termsVersion: string;
} | {
    action: "revoke";
};
export type SiteAIOwnerHandoffRequest = {
    tenantSlug: string;
    ownerSubject: string;
};
export type SiteAIOwnerHandoff = {
    code: string;
    redeemUrl: string;
};
/** What one own key is doing now. */
export type SiteAIKeyStatus = "checking" | "in-use" | "scheduled" | "standby" | "expired" | "refused" | "unchecked";
/** Why an unchecked key's check could not finish. */
export type SiteAIKeyCheckFailure = "provider-unavailable" | "unusable-response" | "key-unreadable";
/** Why the provider refused a key: not valid, not allowed to use the model, or no credit. Absent when unknown. */
export type SiteAIKeyRefusal = "key-rejected" | "access-denied" | "no-credit";
/** The tenant must act on its keys: none is usable, or the key in use expires soon with none to follow. */
export type SiteAIKeyAttention = "key-expiring" | "no-usable-key";
/** One of the tenant's own provider keys. The key itself is never returned. */
export type SiteAIKey = {
    uuid: string;
    provider: SiteAIProvider;
    addedAt: string;
    activeFrom?: string;
    activeUntil?: string;
    verifiedAt?: string;
    refusedAt?: string;
    refusalReason?: SiteAIKeyRefusal;
    checkFailure?: SiteAIKeyCheckFailure;
    status: SiteAIKeyStatus;
};
export type SiteAISettings = {
    aiMode: SiteAIMode;
    aiProvider: SiteAIProvider;
    monthlyCapUsdMicros: number;
    keys: SiteAIKey[];
    keyAttention?: SiteAIKeyAttention;
    ownKeyAvailable?: boolean;
    currentTermsVersion?: string;
    acceptedTermsVersion?: string;
    consentAcceptedAt?: string;
};
/** Own-key mode needs a usable or checking key of the chosen provider; add keys with addAIKey. */
export type SiteAISettingsRequest = {
    aiMode: SiteAIMode;
    /** Omit to keep the current provider. */
    aiProvider?: SiteAIProvider;
    monthlyCapUsdMicros: number;
};
/** Adds one own provider key, optionally valid only from activeFrom until activeUntil. */
export type SiteAIKeyRequest = {
    provider: SiteAIProvider;
    apiKey: string;
    activeFrom?: string;
    activeUntil?: string;
};
export type SiteAIUsageRow = {
    tenantSlug?: string;
    feature: string;
    samplingProduct?: SiteAIProduct;
    provider: string;
    method: string;
    model: string;
    payer: string;
    priceRevision: string;
    attempts: number;
    unsettledAttempts: number;
    unknownCostAttempts: number;
    failedAttempts: number;
    notSentAttempts: number;
    inputTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
    searches: number;
    pages: number;
    audioMilliseconds: number;
    confirmedCostUsdMicros: number;
    estimatedCostUsdMicros: number;
    capAccountedUsdMicros: number;
};
export type SiteAIUsage = {
    period: SiteAIUsagePeriod;
    from: string;
    until: string;
    rows: SiteAIUsageRow[];
};
export type SiteAITenantUsage = SiteAIUsage & {
    period: "month";
    aiMode: SiteAIMode;
    monthlyCapUsdMicros: number;
    monthlyCapUsedUsdMicros?: number;
};
export type SiteAIPlatformUsage = SiteAIUsage & {
    samplingMonthlyCapUsdMicros: number;
};
