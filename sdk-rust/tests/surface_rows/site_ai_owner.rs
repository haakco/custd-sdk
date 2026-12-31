//! Rows for the AI owner handoff, its redeem and the owner session it opens.

use custd_sdk::{
    SiteAIConsentAction, SiteAIConsentRequest, SiteAIKeyRequest, SiteAIMode,
    SiteAIOwnerHandoffRequest, SiteAIOwnerHandoffResponse, SiteAIOwnerSession, SiteAIOwnerSettings,
    SiteAIProvider, SiteAISettings, SiteAISettingsRequest, redeem_site_ai_owner_handoff,
};

use super::round_trip;
use crate::support::{Answer, answer};
use crate::surface_conformance::{Clients, Row, after, bodiless, row};

const SETTINGS: &str = r#"{"tenantSlug":"acme","sessionBinding":"b-1","settings":{"aiMode":"off","aiProvider":"deepseek","keys":[],"monthlyCapUsdMicros":0}}"#;

fn handoff(c: &Clients) -> SiteAIOwnerHandoffResponse {
    SiteAIOwnerHandoffResponse {
        code: "code-1".to_owned(),
        redeem_url: format!("{}/api/v1/site-ai-owner/redeem", c.base_url),
    }
}

fn redeemed() -> Answer {
    Answer {
        status: 303,
        headers: vec![(
            "Set-Cookie",
            "__Host-custd-site-ai-owner=h-1; Path=/; Secure; HttpOnly",
        )],
        body: String::new(),
    }
}

fn session(c: &Clients) -> SiteAIOwnerSession {
    redeem_site_ai_owner_handoff(&handoff(c), "https://hub.example").unwrap()
}

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api POST /api/v1/site-domains/ai-owner-handoffs",
            "/api/v1/site-domains/ai-owner-handoffs",
            |c| {
                let request = SiteAIOwnerHandoffRequest {
                    tenant_slug: "acme".to_owned(),
                    owner_subject: "owner-1".to_owned(),
                };
                drop(c.custd.create_site_ai_owner_handoff(&request))
            },
            round_trip::<SiteAIOwnerHandoffResponse>,
        ),
        bodiless(
            "admin-api POST /api/v1/site-ai-owner/redeem",
            "/api/v1/site-ai-owner/redeem",
            |c| {
                drop(redeem_site_ai_owner_handoff(
                    &handoff(c),
                    "https://hub.example",
                ))
            },
        ),
        after(
            || vec![redeemed()],
            row(
                "admin-api GET /api/v1/site-ai-owner/settings",
                "/api/v1/site-ai-owner/settings",
                |c| drop(session(c).get_settings()),
                round_trip::<SiteAIOwnerSettings>,
            ),
        ),
        after(
            || vec![redeemed(), answer(200, SETTINGS)],
            row(
                "admin-api PUT /api/v1/site-ai-owner/settings",
                "/api/v1/site-ai-owner/settings",
                |c| {
                    let request = SiteAISettingsRequest {
                        ai_mode: SiteAIMode::Platform,
                        ai_provider: None,
                        monthly_cap_usd_micros: 1,
                    };
                    drop(session(c).set_settings(&request))
                },
                round_trip::<SiteAISettings>,
            ),
        ),
        after(
            || vec![redeemed(), answer(200, SETTINGS)],
            row(
                "admin-api POST /api/v1/site-ai-owner/keys",
                "/api/v1/site-ai-owner/keys",
                |c| {
                    let request = SiteAIKeyRequest {
                        provider: SiteAIProvider::OpenAI,
                        api_key: "k".to_owned(),
                        active_from: None,
                        active_until: None,
                    };
                    drop(session(c).add_key(&request))
                },
                round_trip::<SiteAISettings>,
            ),
        ),
        after(
            || vec![redeemed(), answer(200, SETTINGS)],
            row(
                "admin-api DELETE /api/v1/site-ai-owner/keys/{keyUuid}",
                "/api/v1/site-ai-owner/keys/k-1",
                |c| drop(session(c).remove_key("k-1")),
                round_trip::<SiteAISettings>,
            ),
        ),
        after(
            || vec![redeemed(), answer(200, SETTINGS)],
            row(
                "admin-api POST /api/v1/site-ai-owner/keys/{keyUuid}/check",
                "/api/v1/site-ai-owner/keys/k-1/check",
                |c| drop(session(c).check_key("k-1")),
                round_trip::<SiteAISettings>,
            ),
        ),
        after(
            || vec![redeemed(), answer(200, SETTINGS)],
            row(
                "admin-api PUT /api/v1/site-ai-owner/consent",
                "/api/v1/site-ai-owner/consent",
                |c| {
                    let request = SiteAIConsentRequest {
                        action: SiteAIConsentAction::Grant,
                        terms_version: None,
                    };
                    drop(session(c).set_consent(&request))
                },
                round_trip::<SiteAISettings>,
            ),
        ),
    ]
}
