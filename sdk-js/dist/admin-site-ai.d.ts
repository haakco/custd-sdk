export type SiteAIMode = "off" | "platform" | "own-key";
/** The AI provider that holds the key. Platform mode is always DeepSeek. */
export type SiteAIProvider = "deepseek" | "openai" | "anthropic" | "google";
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
export type SiteAISettings = {
    aiMode: SiteAIMode;
    aiProvider: SiteAIProvider;
    monthlyCapUsdMicros: number;
    keyConfigured: boolean;
    ownKeyAvailable?: boolean;
    /** The provider refused the key or its balance. Replace the key. */
    keyRefused?: boolean;
    currentTermsVersion?: string;
    acceptedTermsVersion?: string;
    consentAcceptedAt?: string;
};
export type SiteAISettingsRequest = {
    aiMode: SiteAIMode;
    /** Omit to keep the current provider. Changing it requires a new apiKey. */
    aiProvider?: SiteAIProvider;
    monthlyCapUsdMicros: number;
    apiKey?: string;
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
