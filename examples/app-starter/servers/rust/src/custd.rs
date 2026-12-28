//! What the server asks of Custd. The SDK waits for each reply, so async code calls it through `blocking`.

use std::{fmt::Display, sync::Arc};

use axum::http::StatusCode;
use custd_sdk::{
    AppUserGateway, AppUserGatewayImports, AppUserImportField, ApplicationPrincipal, CustdClient,
    FieldRule, NotifyRequest, NotifyResult,
};
use serde_json::Value;
use tokio::{runtime::Handle, task::spawn_blocking};

use crate::{
    requests::Refusal,
    store::{Store, Task, imported_task_prefix},
};

pub async fn blocking<T: Send + 'static>(
    call: impl FnOnce() -> T + Send + 'static,
) -> Result<T, Refusal> {
    spawn_blocking(call).await.map_err(|panic| {
        Refusal::failed(StatusCode::INTERNAL_SERVER_ERROR, "internal_error", panic)
    })
}

/// Emails someone. It needs no template: Custd sends the title and body.
///
/// Custd sends each source key once, so every email needs its own.
pub fn send_email(
    client: &CustdClient,
    source_key: String,
    event_key: &str,
    recipient: &str,
    title: String,
    body: String,
) -> Result<NotifyResult, String> {
    let sent = client
        .app()
        .inbox()
        .notify(&NotifyRequest {
            source_key,
            event_key: event_key.to_owned(),
            // The address may belong to someone without an account, so it stands in for the person.
            recipient_subject: recipient.to_owned(),
            recipient_email: Some(recipient.to_owned()),
            preferred_channels: vec!["email".to_owned()],
            title,
            body,
            ..NotifyRequest::default()
        })
        .map_err(|error| error.to_string())?;
    match sent.chosen_channel.as_deref() {
        Some("email") => Ok(sent),
        _ => Err(format!("the email was not sent: {}", sent.status)),
    }
}

/// Serves Custd's ready-made screens (team, inbox, CSV import) to the web app.
pub fn gateway(client: &CustdClient, store: &Arc<Store>) -> custd_sdk::Result<AppUserGateway> {
    let (committed, undone) = (Arc::clone(store), Arc::clone(store));
    let runtime = Handle::current();
    let undo_runtime = runtime.clone();
    AppUserGateway::new(
        client.app(),
        AppUserGatewayImports {
            fields: vec![AppUserImportField {
                rule: FieldRule {
                    name: "title".to_owned(),
                    r#type: "string".to_owned(),
                    required: Some(true),
                },
                label: Some("Task title".to_owned()),
            }],
            on_committed: Some(Arc::new(move |principal, import_id, rows| {
                let tasks = rows
                    .iter()
                    .map(|row| {
                        imported_task(
                            principal,
                            import_id,
                            row.row_number,
                            row.values.get("title"),
                        )
                    })
                    .collect();
                runtime
                    .block_on(committed.create_missing(tasks))
                    .inspect_err(|error| log_import_failure(import_id, error))?;
                Ok(())
            })),
            on_undone: Some(Arc::new(move |principal, import_id| {
                undo_runtime
                    .block_on(undone.delete_imported(&principal.organisation_id, import_id))
                    .inspect_err(|error| log_import_failure(import_id, error))?;
                Ok(())
            })),
            ..AppUserGatewayImports::default()
        },
    )
}

fn imported_task(
    principal: &ApplicationPrincipal,
    import_id: &str,
    row: i64,
    title: Option<&Value>,
) -> Task {
    let id = format!("{}{row}", imported_task_prefix(import_id));
    let title = title.and_then(Value::as_str).unwrap_or_default().trim();
    Task::new(id, &principal.organisation_id, title, &principal.subject)
}

/// Keeps the reason: the gateway tells the browser only that the import did not finish.
fn log_import_failure(import_id: &str, error: &impl Display) {
    eprintln!("import {import_id}: {error}");
}
