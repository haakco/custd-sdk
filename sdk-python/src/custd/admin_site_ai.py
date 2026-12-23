"""Site Insights AI policy, consent and billing usage wire types."""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

SCOPE_TEMPLATE_SITE_AI_READ = "site-ai-read"

SiteAIMode = Literal["off", "platform", "own-key"]
# The AI provider that holds the key. Platform mode is always DeepSeek.
SiteAIProvider = Literal["deepseek", "openai", "anthropic", "google", "meta"]
SiteAIProduct = Literal["hosting", "custd", "cb", "awthy"]
SiteAIUsagePeriod = Literal["day", "month", "previous-month"]


# What one own key is doing now.
SiteAIKeyStatus = Literal["checking", "in-use", "scheduled", "standby", "expired", "refused", "unchecked"]
# Why an unchecked key's check could not finish.
SiteAIKeyCheckFailure = Literal["provider-unavailable", "unusable-response", "key-unreadable"]
# Why the provider refused a key: not valid, not allowed to use the model, or no credit.
SiteAIKeyRefusal = Literal["key-rejected", "access-denied", "no-credit"]
# Set when the tenant must act on its keys.
SiteAIKeyAttention = Literal["key-expiring", "no-usable-key"]


class SiteAIKey(TypedDict):
    """One of the tenant's own provider keys. The key itself is never returned."""

    uuid: str
    provider: SiteAIProvider
    addedAt: str
    activeFrom: NotRequired[str]
    activeUntil: NotRequired[str]
    verifiedAt: NotRequired[str]
    refusedAt: NotRequired[str]
    refusalReason: NotRequired[SiteAIKeyRefusal]
    checkFailure: NotRequired[SiteAIKeyCheckFailure]
    status: SiteAIKeyStatus


class SiteAISettings(TypedDict):
    aiMode: SiteAIMode
    aiProvider: SiteAIProvider
    monthlyCapUsdMicros: int
    keys: list[SiteAIKey] | None
    keyAttention: NotRequired[SiteAIKeyAttention]
    ownKeyAvailable: NotRequired[bool]
    currentTermsVersion: NotRequired[str]
    acceptedTermsVersion: NotRequired[str]
    consentAcceptedAt: NotRequired[str]


class SiteAISettingsRequest(TypedDict):
    """Own-key mode needs a usable or checking key of the chosen provider; add keys with ``add_ai_key``."""

    aiMode: SiteAIMode
    # Omit to keep the current provider.
    aiProvider: NotRequired[SiteAIProvider]
    monthlyCapUsdMicros: int


class SiteAIKeyRequest(TypedDict):
    """One own provider key, optionally valid only from ``activeFrom`` until ``activeUntil`` (RFC 3339)."""

    provider: SiteAIProvider
    apiKey: str
    activeFrom: NotRequired[str]
    activeUntil: NotRequired[str]


class SiteAIGrantConsentRequest(TypedDict):
    action: Literal["grant"]
    termsVersion: str


class SiteAIRevokeConsentRequest(TypedDict):
    action: Literal["revoke"]


SiteAIConsentRequest = SiteAIGrantConsentRequest | SiteAIRevokeConsentRequest


class SiteAIOwnerHandoffRequest(TypedDict):
    """A data space the calling broker owns and the broker's opaque owner subject (1-96 of A-Z, a-z, 0-9, _ or -)."""

    tenantSlug: str
    ownerSubject: str


class SiteAIOwnerHandoff(TypedDict):
    """A single-use code (valid for one minute) and the address the owner's browser redeems it at."""

    code: str
    redeemUrl: str


class SiteAIOwnerSettings(TypedDict):
    """The owner session's tenant and settings; each change presents ``sessionBinding``."""

    tenantSlug: str
    sessionBinding: str
    settings: SiteAISettings


class SiteAIUsageRow(TypedDict):
    tenantSlug: NotRequired[str]
    feature: str
    samplingProduct: NotRequired[SiteAIProduct]
    provider: str
    method: str
    model: str
    payer: str
    priceRevision: str
    attempts: int
    unsettledAttempts: int
    unknownCostAttempts: int
    failedAttempts: int
    notSentAttempts: int
    inputTokens: int
    cachedInputTokens: int
    outputTokens: int
    searches: int
    pages: int
    audioMilliseconds: int
    confirmedCostUsdMicros: int
    estimatedCostUsdMicros: int
    capAccountedUsdMicros: int


_SiteAIUsageWindow = TypedDict("_SiteAIUsageWindow", {"from": str, "until": str, "rows": list[SiteAIUsageRow]})


class SiteAIUsage(_SiteAIUsageWindow):
    period: SiteAIUsagePeriod


class SiteAITenantUsage(_SiteAIUsageWindow):
    period: Literal["month"]
    aiMode: SiteAIMode
    monthlyCapUsdMicros: int
    monthlyCapUsedUsdMicros: NotRequired[int]


class SiteAIPlatformUsage(SiteAIUsage):
    samplingMonthlyCapUsdMicros: int
