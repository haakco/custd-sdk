//! Self-contained HTML callback pages returned by the localhost OAuth listener.

pub(crate) const CALLBACK_CSP: &str = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const MAX_APP_NAME_CHARS: usize = 80;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CallbackOutcome {
    Succeeded,
    Refused,
    Invalid,
}

pub(crate) struct RenderedCallbackPage {
    pub(crate) status: &'static str,
    pub(crate) html: String,
}

pub(crate) fn render_callback_page(
    outcome: CallbackOutcome,
    app_name: Option<&str>,
) -> RenderedCallbackPage {
    let clean_name = sanitize_app_name(app_name);
    let escaped_name = clean_name.as_deref().map(escape_html);
    let target = escaped_name.as_deref().unwrap_or("the app");
    let eyebrow = escaped_name.as_deref().unwrap_or("Sign-in");
    let title_suffix = match escaped_name.as_deref() {
        Some(name) => format!(" · {name}"),
        None => String::new(),
    };

    let (status, doc_title, tone, role, aria_live, icon, heading, description, next_step) =
        match outcome {
            CallbackOutcome::Succeeded => (
                "200 OK",
                "Signed in",
                "success",
                "status",
                "polite",
                CHECK_ICON,
                "You're signed in",
                "Authorization is complete and your account is connected.",
                format!("Return to {target} to continue."),
            ),
            CallbackOutcome::Refused => (
                "400 Bad Request",
                "Sign-in cancelled",
                "error",
                "alert",
                "assertive",
                CROSS_ICON,
                "Sign-in was not completed",
                "Authorization was cancelled or refused. Nothing was connected.",
                format!("Return to {target} if you'd like to try again."),
            ),
            CallbackOutcome::Invalid => (
                "400 Bad Request",
                "Sign-in link invalid",
                "error",
                "alert",
                "assertive",
                CROSS_ICON,
                "Sign-in link could not be verified",
                "This callback is invalid or no longer active.",
                format!("Start sign-in again from {target}."),
            ),
        };

    let html = format!(
        r#"<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{doc_title}{title_suffix}</title>
  <style>
    :root {{
      color-scheme: light dark;
      --bg: oklch(0.985 0.002 220);
      --fg: oklch(0.205 0.01 240);
      --card: oklch(1 0 0);
      --muted: oklch(0.49 0.012 240);
      --border: oklch(0.91 0.005 240);
      --primary: oklch(0.55 0.1 195);
      --success: oklch(0.56 0.14 150);
      --success-bg: oklch(0.95 0.04 150);
      --error: oklch(0.57 0.21 27);
      --error-bg: oklch(0.96 0.035 27);
      --shadow: 0 1px 2px oklch(0.2 0.01 240 / 5%), 0 12px 32px -12px oklch(0.2 0.01 240 / 12%);
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      min-height: 100vh;
      margin: 0;
      display: grid;
      place-items: center;
      padding: 24px 16px;
      color: var(--fg);
      background: var(--bg);
      -webkit-font-smoothing: antialiased;
    }}
    main {{
      width: min(100%, 440px);
      padding: 32px;
      border: 1px solid var(--border);
      border-radius: 14px;
      background: var(--card);
      box-shadow: var(--shadow);
    }}
    .eyebrow {{
      margin: 0 0 20px;
      color: var(--primary);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: .08em;
      text-transform: uppercase;
    }}
    .header {{
      display: flex;
      align-items: center;
      gap: 14px;
    }}
    .badge {{
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 999px;
      display: grid;
      place-items: center;
      color: var(--success);
      background: var(--success-bg);
    }}
    .error .badge {{
      color: var(--error);
      background: var(--error-bg);
    }}
    .badge svg {{ width: 20px; height: 20px; }}
    h1 {{
      margin: 0;
      font-size: 21px;
      line-height: 1.25;
      font-weight: 600;
      letter-spacing: -.015em;
    }}
    .desc {{
      margin: 12px 0 0;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.55;
    }}
    .footer {{
      margin-top: 24px;
      padding-top: 18px;
      border-top: 1px solid var(--border);
    }}
    .next {{
      margin: 0;
      color: var(--fg);
      font-size: 14px;
      font-weight: 600;
      line-height: 1.45;
    }}
    .hint {{
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.45;
    }}
    @media (prefers-color-scheme: dark) {{
      :root {{
        --bg: oklch(0.16 0.01 240);
        --fg: oklch(0.96 0.004 220);
        --card: oklch(0.21 0.012 240);
        --muted: oklch(0.71 0.012 240);
        --border: oklch(1 0 0 / 12%);
        --primary: oklch(0.7 0.11 195);
        --success: oklch(0.72 0.15 150);
        --success-bg: oklch(0.32 0.07 150 / 45%);
        --error: oklch(0.72 0.19 22);
        --error-bg: oklch(0.34 0.09 22 / 45%);
        --shadow: 0 1px 2px oklch(0 0 0 / 30%), 0 16px 36px -12px oklch(0 0 0 / 50%);
      }}
    }}
  </style>
</head>
<body>
  <main>
    <p class="eyebrow">{eyebrow}</p>
    <div class="{tone}" role="{role}" aria-live="{aria_live}">
      <div class="header">
        <span class="badge" aria-hidden="true">{icon}</span>
        <h1>{heading}</h1>
      </div>
      <p class="desc">{description}</p>
    </div>
    <div class="footer">
      <p class="next">{next_step}</p>
      <p class="hint">You can safely close this browser tab.</p>
    </div>
  </main>
</body>
</html>
"#
    );

    RenderedCallbackPage { status, html }
}

const CHECK_ICON: &str = r#"<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>"#;
const CROSS_ICON: &str = r#"<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>"#;

fn sanitize_app_name(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() {
        return None;
    }
    let cleaned: String = trimmed
        .chars()
        .filter(|ch| !ch.is_control())
        .take(MAX_APP_NAME_CHARS)
        .collect();
    let trimmed_cleaned = cleaned.trim();
    if trimmed_cleaned.is_empty() {
        None
    } else {
        Some(trimmed_cleaned.to_owned())
    }
}

fn escape_html(input: &str) -> String {
    let mut escaped = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => escaped.push_str("&amp;"),
            '<' => escaped.push_str("&lt;"),
            '>' => escaped.push_str("&gt;"),
            '"' => escaped.push_str("&quot;"),
            '\'' => escaped.push_str("&#39;"),
            _ => escaped.push(ch),
        }
    }
    escaped
}
