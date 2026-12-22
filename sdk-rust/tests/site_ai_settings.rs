use custd_sdk::{
    SiteAIKeyAttention, SiteAIKeyRefusal, SiteAIKeyRequest, SiteAIKeyStatus, SiteAIMode,
    SiteAIProvider, SiteAISettings, SiteAISettingsRequest,
};
use serde_json::{Value, json};

const FIXTURE: &str = include_str!("../../contract-fixtures/site-ai.json");

// The settings carry each own key's status, and the provider is sent only when the caller
// chooses one. Keys are added through their own request, never with the settings.
#[test]
fn settings_carry_the_own_keys_and_provider() {
    let fixture: Value = serde_json::from_str(FIXTURE).expect("fixture");
    let settings: SiteAISettings =
        serde_json::from_value(fixture["settings"].clone()).expect("settings");
    assert_eq!(settings.ai_provider, SiteAIProvider::OpenAI);
    assert_eq!(
        settings.key_attention,
        Some(SiteAIKeyAttention::KeyExpiring)
    );
    assert_eq!(settings.keys.len(), 2);
    assert_eq!(settings.keys[0].status, SiteAIKeyStatus::InUse);
    assert!(settings.keys[1].refused_at.is_some());
    assert_eq!(
        settings.keys[1].refusal_reason,
        Some(SiteAIKeyRefusal::NoCredit)
    );
    let revoked: SiteAISettings =
        serde_json::from_value(fixture["revoked"].clone()).expect("revoked");
    assert!(revoked.keys.is_empty());

    let mut request = SiteAISettingsRequest {
        ai_mode: SiteAIMode::OwnKey,
        ai_provider: Some(SiteAIProvider::OpenAI),
        monthly_cap_usd_micros: 10_000_000,
    };
    assert_eq!(
        serde_json::to_value(&request).expect("encode"),
        json!({"aiMode": "own-key", "aiProvider": "openai", "monthlyCapUsdMicros": 10_000_000})
    );
    request.ai_provider = None;
    assert!(serde_json::to_value(&request).expect("encode")["aiProvider"].is_null());

    let key = SiteAIKeyRequest {
        provider: SiteAIProvider::OpenAI,
        api_key: "test-only-key".to_owned(),
        active_from: None,
        active_until: Some("2027-01-01T00:00:00Z".to_owned()),
    };
    assert_eq!(
        serde_json::to_value(&key).expect("encode"),
        json!({"provider": "openai", "apiKey": "test-only-key", "activeUntil": "2027-01-01T00:00:00Z"})
    );
    let meta = SiteAIProvider::Meta;
    assert_eq!(serde_json::to_value(meta).expect("encode"), meta.as_str());
    assert_eq!(
        serde_json::from_value::<SiteAIProvider>(json!("meta")).expect("decode"),
        meta
    );
}
