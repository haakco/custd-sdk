//! What a task is, and where tasks are kept. Every call names the organisation, so one never sees another's tasks.

use std::{
    collections::BTreeMap,
    sync::{Mutex, MutexGuard, PoisonError},
    time::Duration,
};

use chrono::{DateTime, SubsecRound, Utc};
use serde::Serialize;
use sqlx::{FromRow, PgPool, postgres::PgPoolOptions};

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub organisation_id: String,
    pub title: String,
    pub completed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attachment_file_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attachment_filename: Option<String>,
    pub created_by: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl Task {
    pub fn new(id: String, organisation_id: &str, title: &str, created_by: &str) -> Self {
        let now = Utc::now().trunc_subsecs(6); // PostgreSQL keeps no more.
        Self {
            id,
            organisation_id: organisation_id.to_owned(),
            title: title.to_owned(),
            completed: false,
            attachment_file_id: None,
            attachment_filename: None,
            created_by: created_by.to_owned(),
            created_at: now,
            updated_at: now,
        }
    }
}

/// The changes to one task. `None` stays as it is.
#[derive(Debug, Default)]
pub struct TaskPatch {
    pub title: Option<String>,
    pub completed: Option<bool>,
}

#[derive(Debug, Default, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct OrgDigest {
    pub organisation_id: String,
    pub open_count: i64,
    pub completed_count: i64,
    pub total_count: i64,
}

/// Starts the ID of every task from one import. The row number completes it, so each row becomes at most one task
/// however often the import is handed over.
pub fn imported_task_prefix(import_id: &str) -> String {
    format!("task-import-{import_id}-")
}

/// Connects with the TLS settings in the URL, and fails at once if the database cannot be used.
pub async fn connect(url: &str) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(10))
        .connect(url)
        .await
}

pub enum Store {
    Postgres(PgPool),
    /// For tests and a first look without PostgreSQL. It forgets everything on exit.
    Memory(Mutex<Vec<Task>>),
}

type Stored<T> = Result<T, sqlx::Error>;

macro_rules! columns {
    () => {
        "id, organisation_id, title, completed, attachment_file_id, attachment_filename,
         created_by, created_at, updated_at"
    };
}

impl Store {
    pub fn memory() -> Self {
        Self::Memory(Mutex::default())
    }

    pub fn name(&self) -> &'static str {
        match self {
            Self::Postgres(_) => "postgres",
            Self::Memory(_) => "memory",
        }
    }

    pub async fn list(&self, org_id: &str) -> Stored<Vec<Task>> {
        match self {
            Self::Postgres(pool) => {
                sqlx::query_as(concat!(
                    "SELECT ",
                    columns!(),
                    " FROM tasks WHERE organisation_id = $1 ORDER BY created_at DESC"
                ))
                .bind(org_id)
                .fetch_all(pool)
                .await
            }
            Self::Memory(tasks) => {
                let mut found: Vec<Task> = lock(tasks)
                    .iter()
                    .filter(|task| task.organisation_id == org_id)
                    .cloned()
                    .collect();
                found.sort_by_key(|task| std::cmp::Reverse(task.created_at));
                Ok(found)
            }
        }
    }

    pub async fn summarize_by_organisation(&self) -> Stored<Vec<OrgDigest>> {
        match self {
            Self::Postgres(pool) => {
                sqlx::query_as(
                    "SELECT organisation_id,
                            COUNT(*) FILTER (WHERE NOT completed) AS open_count,
                            COUNT(*) FILTER (WHERE completed) AS completed_count,
                            COUNT(*) AS total_count
                     FROM tasks GROUP BY organisation_id ORDER BY organisation_id",
                )
                .fetch_all(pool)
                .await
            }
            Self::Memory(tasks) => {
                let mut digests = BTreeMap::<String, OrgDigest>::new();
                for task in lock(tasks).iter() {
                    let digest = digests.entry(task.organisation_id.clone()).or_default();
                    digest.organisation_id.clone_from(&task.organisation_id);
                    digest.open_count += i64::from(!task.completed);
                    digest.completed_count += i64::from(task.completed);
                    digest.total_count += 1;
                }
                Ok(digests.into_values().collect())
            }
        }
    }

    /// Stores the tasks whose ID is not stored yet, all or none, so a repeated import changes nothing.
    pub async fn create_missing(&self, new: Vec<Task>) -> Stored<()> {
        match self {
            Self::Postgres(pool) => {
                let mut transaction = pool.begin().await?;
                for task in new {
                    sqlx::query(
                        "INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
                         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING",
                    )
                    .bind(task.id)
                    .bind(task.organisation_id)
                    .bind(task.title)
                    .bind(task.completed)
                    .bind(task.created_by)
                    .bind(task.created_at)
                    .bind(task.updated_at)
                    .execute(&mut *transaction)
                    .await?;
                }
                transaction.commit().await
            }
            Self::Memory(tasks) => {
                let mut tasks = lock(tasks);
                for task in new {
                    if !tasks.iter().any(|stored| stored.id == task.id) {
                        tasks.push(task);
                    }
                }
                Ok(())
            }
        }
    }

    pub async fn delete_imported(&self, org_id: &str, import_id: &str) -> Stored<()> {
        let prefix = imported_task_prefix(import_id);
        match self {
            Self::Postgres(pool) => {
                sqlx::query("DELETE FROM tasks WHERE organisation_id = $1 AND starts_with(id, $2)")
                    .bind(org_id)
                    .bind(prefix)
                    .execute(pool)
                    .await?;
            }
            Self::Memory(tasks) => {
                lock(tasks)
                    .retain(|task| task.organisation_id != org_id || !task.id.starts_with(&prefix));
            }
        }
        Ok(())
    }

    pub async fn update(&self, org_id: &str, id: &str, patch: TaskPatch) -> Stored<Option<Task>> {
        match self {
            Self::Postgres(pool) => {
                sqlx::query_as(concat!(
                    "UPDATE tasks
                     SET title = COALESCE($3, title), completed = COALESCE($4, completed), updated_at = $5
                     WHERE id = $1 AND organisation_id = $2 RETURNING ",
                    columns!()
                ))
                .bind(id)
                .bind(org_id)
                .bind(patch.title)
                .bind(patch.completed)
                .bind(Utc::now())
                .fetch_optional(pool)
                .await
            }
            Self::Memory(tasks) => Ok(change(tasks, org_id, id, |task| {
                task.title = patch.title.unwrap_or_else(|| task.title.clone());
                task.completed = patch.completed.unwrap_or(task.completed);
            })),
        }
    }

    pub async fn toggle_complete(&self, org_id: &str, id: &str) -> Stored<Option<Task>> {
        match self {
            Self::Postgres(pool) => {
                sqlx::query_as(concat!(
                    "UPDATE tasks SET completed = NOT completed, updated_at = $3
                     WHERE id = $1 AND organisation_id = $2 RETURNING ",
                    columns!()
                ))
                .bind(id)
                .bind(org_id)
                .bind(Utc::now())
                .fetch_optional(pool)
                .await
            }
            Self::Memory(tasks) => Ok(change(tasks, org_id, id, |task| {
                task.completed = !task.completed;
            })),
        }
    }

    pub async fn set_attachment(
        &self,
        org_id: &str,
        id: &str,
        file_id: &str,
        filename: &str,
    ) -> Stored<Option<Task>> {
        match self {
            Self::Postgres(pool) => {
                sqlx::query_as(concat!(
                    "UPDATE tasks SET attachment_file_id = $3, attachment_filename = $4, updated_at = $5
                     WHERE id = $1 AND organisation_id = $2 RETURNING ",
                    columns!()
                ))
                .bind(id)
                .bind(org_id)
                .bind(file_id)
                .bind(filename)
                .bind(Utc::now())
                .fetch_optional(pool)
                .await
            }
            Self::Memory(tasks) => Ok(change(tasks, org_id, id, |task| {
                task.attachment_file_id = Some(file_id.to_owned());
                task.attachment_filename = Some(filename.to_owned());
            })),
        }
    }

    pub async fn get(&self, org_id: &str, id: &str) -> Stored<Option<Task>> {
        match self {
            Self::Postgres(pool) => {
                sqlx::query_as(concat!(
                    "SELECT ",
                    columns!(),
                    " FROM tasks WHERE id = $1 AND organisation_id = $2"
                ))
                .bind(id)
                .bind(org_id)
                .fetch_optional(pool)
                .await
            }
            Self::Memory(tasks) => Ok(lock(tasks)
                .iter()
                .find(|task| task.id == id && task.organisation_id == org_id)
                .cloned()),
        }
    }

    pub async fn delete(&self, org_id: &str, id: &str) -> Stored<bool> {
        match self {
            Self::Postgres(pool) => {
                let deleted =
                    sqlx::query("DELETE FROM tasks WHERE id = $1 AND organisation_id = $2")
                        .bind(id)
                        .bind(org_id)
                        .execute(pool)
                        .await?;
                Ok(deleted.rows_affected() > 0)
            }
            Self::Memory(tasks) => {
                let mut tasks = lock(tasks);
                let before = tasks.len();
                tasks.retain(|task| task.id != id || task.organisation_id != org_id);
                Ok(tasks.len() < before)
            }
        }
    }
}

fn lock(tasks: &Mutex<Vec<Task>>) -> MutexGuard<'_, Vec<Task>> {
    tasks.lock().unwrap_or_else(PoisonError::into_inner)
}

fn change(
    tasks: &Mutex<Vec<Task>>,
    org_id: &str,
    id: &str,
    apply: impl FnOnce(&mut Task),
) -> Option<Task> {
    let mut tasks = lock(tasks);
    let task = tasks
        .iter_mut()
        .find(|task| task.id == id && task.organisation_id == org_id)?;
    apply(task);
    task.updated_at = Utc::now();
    Some(task.clone())
}
