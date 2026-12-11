use custd_sdk::{SiteAIMode, SiteAIProvider, SiteAISettings, SiteAISettingsRequest};
use serde_json::{Value, json};

const FIXTURE: &str = include_str!("../../contract-fixtures/site-ai.json");

// The provider decodes from the settings and is sent only when the caller chooses one.
#[test]
fn settings_carry_the_own_key_provider() {
    let fixture: Value = serde_json::from_str(FIXTURE).expect("fixture");
    let settings: SiteAISettings =
        serde_json::from_value(fixture["settings"].clone()).expect("settings");
    assert_eq!(settings.ai_provider, SiteAIProvider::OpenAI);

    let mut request = SiteAISettingsRequest {
        ai_mode: SiteAIMode::OwnKey,
        ai_provider: Some(SiteAIProvider::OpenAI),
        api_key: Some("test-only-key".to_owned()),
        monthly_cap_usd_micros: 10_000_000,
    };
    assert_eq!(
        serde_json::to_value(&request).expect("encode"),
        json!({"aiMode": "own-key", "aiProvider": "openai", "apiKey": "test-only-key", "monthlyCapUsdMicros": 10_000_000})
    );
    request.ai_provider = None;
    assert!(serde_json::to_value(&request).expect("encode")["aiProvider"].is_null());
}
