//! The daily digest that custd.yaml schedules.

use std::error::Error;

use chrono::{DateTime, Utc};
use custd_sdk::CustdClient;
use serde::Serialize;
use uuid::Uuid;

use crate::{
    custd::send_email,
    store::{OrgDigest, Store},
};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    event: &'static str,
    storage: &'static str,
    organisations: Vec<OrgDigest>,
    total_tasks: i64,
    open_tasks: i64,
    completed_tasks: i64,
    notified: u8,
    generated_at: DateTime<Utc>,
}

/// Counts every organisation's tasks, and emails the totals when a recipient is given.
pub async fn run(
    store: &Store,
    email: Option<(CustdClient, String)>,
) -> Result<Report, Box<dyn Error + Send + Sync>> {
    let organisations = store.summarize_by_organisation().await?;
    let open: i64 = organisations.iter().map(|digest| digest.open_count).sum();
    let completed: i64 = organisations
        .iter()
        .map(|digest| digest.completed_count)
        .sum();
    let total = open + completed;
    let notified = u8::from(email.is_some());
    if let Some((client, recipient)) = email {
        let title = format!("Daily task digest: {open} open tasks");
        let body = format!(
            "Daily digest across {} organisations: {open} open, {completed} completed ({total} total).",
            organisations.len()
        );
        let source_key = format!("daily-digest:{}", Uuid::new_v4());
        tokio::task::spawn_blocking(move || {
            send_email(
                &client,
                source_key,
                "task.daily_digest",
                &recipient,
                title,
                body,
            )
        })
        .await??;
    }
    Ok(Report {
        event: "daily_digest",
        storage: store.name(),
        organisations,
        total_tasks: total,
        open_tasks: open,
        completed_tasks: completed,
        notified,
        generated_at: Utc::now(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::{Task, TaskPatch};

    #[tokio::test]
    async fn counts_tasks() {
        let store = Store::memory();
        let tasks =
            ["task-1", "task-2"].map(|id| Task::new(id.to_owned(), "org-alpha", "T", "user-1"));
        store.create_missing(tasks.into()).await.unwrap();
        let done = TaskPatch {
            completed: Some(true),
            ..TaskPatch::default()
        };
        store.update("org-alpha", "task-2", done).await.unwrap();

        let report = run(&store, None).await.unwrap();
        assert_eq!(
            (
                report.total_tasks,
                report.open_tasks,
                report.completed_tasks
            ),
            (2, 1, 1)
        );
        assert_eq!(report.notified, 0);
    }
}
