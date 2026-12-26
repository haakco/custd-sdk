use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::io::Read;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use custd_sdk::{
    APP_USER_GATEWAY_PREFIX, AppFileGrantRequest, AppFileUploadOptions, AppUserGateway,
    AppUserGatewayImports, AppUserGatewayRequest, AppUserGatewayResponse, AppUserImportField,
    AppUserImportedRow, ApplicationPrincipal, ApplicationTokenVerifier, CustdClient, FieldRule,
    NotifyRequest, NotifyResult,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

#[derive(Debug, Clone, Serialize, Deserialize)]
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
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskPatch {
    pub title: Option<String>,
    pub completed: Option<bool>,
}

pub trait TaskStore: Send + Sync {
    fn storage_name(&self) -> &'static str;
    fn list(&self, org_id: &str) -> Result<Vec<Task>, String>;
    fn create(&self, task: Task) -> Result<Task, String>;
    /// Stores the tasks whose ID is not stored yet, so a repeated import changes nothing.
    fn create_missing(&self, tasks: Vec<Task>) -> Result<(), String>;
    fn delete_imported(&self, org_id: &str, import_id: &str) -> Result<(), String>;
    fn update(
        &self,
        org_id: &str,
        task_id: &str,
        patch: &TaskPatch,
    ) -> Result<Option<Task>, String>;
    fn toggle_complete(&self, org_id: &str, task_id: &str) -> Result<Option<Task>, String>;
    fn set_attachment(
        &self,
        org_id: &str,
        task_id: &str,
        file_id: &str,
        filename: &str,
    ) -> Result<Option<Task>, String>;
    fn get(&self, org_id: &str, task_id: &str) -> Result<Option<Task>, String>;
    fn delete(&self, org_id: &str, task_id: &str) -> Result<bool, String>;
}

/// Starts the ID of every task from one import. The row number completes it, so each row becomes at
/// most one task however often the import is handed over.
fn imported_task_prefix(import_id: &str) -> String {
    format!("task-import-{import_id}-")
}

pub struct PostgresTaskStore {
    client: Mutex<postgres::Client>,
}

impl PostgresTaskStore {
    pub fn connect(dsn: &str) -> Result<Self, String> {
        let mut client = postgres::Client::connect(dsn, postgres::NoTls)
            .map_err(|e| format!("postgres connect: {e}"))?;
        client
            .simple_query("SELECT 1")
            .map_err(|e| format!("postgres ping: {e}"))?;
        Ok(Self {
            client: Mutex::new(client),
        })
    }

    fn row_to_task(row: &postgres::Row) -> Task {
        Task {
            id: row.get(0),
            organisation_id: row.get(1),
            title: row.get(2),
            completed: row.get(3),
            attachment_file_id: row.get(4),
            attachment_filename: row.get(5),
            created_by: row.get(6),
            created_at: row.get(7),
            updated_at: row.get(8),
        }
    }
}

const SELECT_TASK_COLS: &str = r#"
    id, organisation_id, title, completed,
    attachment_file_id, attachment_filename, created_by,
    to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
"#;

impl TaskStore for PostgresTaskStore {
    fn storage_name(&self) -> &'static str {
        "postgres"
    }

    fn list(&self, org_id: &str) -> Result<Vec<Task>, String> {
        let sql = format!(
            "SELECT {SELECT_TASK_COLS} FROM tasks WHERE organisation_id = $1 ORDER BY created_at DESC"
        );
        let rows = self
            .client
            .lock()
            .unwrap()
            .query(&sql, &[&org_id])
            .map_err(|e| e.to_string())?;
        Ok(rows.iter().map(Self::row_to_task).collect())
    }

    fn create(&self, task: Task) -> Result<Task, String> {
        let now = SystemTime::now();
        let sql = format!(
            "INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at) \
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING {SELECT_TASK_COLS}"
        );
        let row = self
            .client
            .lock()
            .unwrap()
            .query_one(
                &sql,
                &[
                    &task.id,
                    &task.organisation_id,
                    &task.title,
                    &task.completed,
                    &task.created_by,
                    &now,
                    &now,
                ],
            )
            .map_err(|e| e.to_string())?;
        Ok(Self::row_to_task(&row))
    }

    fn create_missing(&self, tasks: Vec<Task>) -> Result<(), String> {
        let now = SystemTime::now();
        let mut client = self.client.lock().unwrap();
        let mut tx = client.transaction().map_err(|e| e.to_string())?;
        for task in &tasks {
            tx.execute(
                "INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at) \
                 VALUES ($1, $2, $3, $4, $5, $6, $6) ON CONFLICT (id) DO NOTHING",
                &[
                    &task.id,
                    &task.organisation_id,
                    &task.title,
                    &task.completed,
                    &task.created_by,
                    &now,
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())
    }

    fn delete_imported(&self, org_id: &str, import_id: &str) -> Result<(), String> {
        self.client
            .lock()
            .unwrap()
            .execute(
                "DELETE FROM tasks WHERE organisation_id = $1 AND starts_with(id, $2)",
                &[&org_id, &imported_task_prefix(import_id)],
            )
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    fn update(
        &self,
        org_id: &str,
        task_id: &str,
        patch: &TaskPatch,
    ) -> Result<Option<Task>, String> {
        let now = SystemTime::now();
        let sql = format!(
            "UPDATE tasks \
             SET title = COALESCE($3, title), completed = COALESCE($4, completed), updated_at = $5 \
             WHERE id = $1 AND organisation_id = $2 RETURNING {SELECT_TASK_COLS}"
        );
        let row = self
            .client
            .lock()
            .unwrap()
            .query_opt(
                &sql,
                &[&task_id, &org_id, &patch.title, &patch.completed, &now],
            )
            .map_err(|e| e.to_string())?;
        Ok(row.as_ref().map(Self::row_to_task))
    }

    fn toggle_complete(&self, org_id: &str, task_id: &str) -> Result<Option<Task>, String> {
        let now = SystemTime::now();
        let sql = format!(
            "UPDATE tasks SET completed = NOT completed, updated_at = $3 \
             WHERE id = $1 AND organisation_id = $2 RETURNING {SELECT_TASK_COLS}"
        );
        let row = self
            .client
            .lock()
            .unwrap()
            .query_opt(&sql, &[&task_id, &org_id, &now])
            .map_err(|e| e.to_string())?;
        Ok(row.as_ref().map(Self::row_to_task))
    }

    fn set_attachment(
        &self,
        org_id: &str,
        task_id: &str,
        file_id: &str,
        filename: &str,
    ) -> Result<Option<Task>, String> {
        let now = SystemTime::now();
        let sql = format!(
            "UPDATE tasks SET attachment_file_id = $3, attachment_filename = $4, updated_at = $5 \
             WHERE id = $1 AND organisation_id = $2 RETURNING {SELECT_TASK_COLS}"
        );
        let row = self
            .client
            .lock()
            .unwrap()
            .query_opt(&sql, &[&task_id, &org_id, &file_id, &filename, &now])
            .map_err(|e| e.to_string())?;
        Ok(row.as_ref().map(Self::row_to_task))
    }

    fn get(&self, org_id: &str, task_id: &str) -> Result<Option<Task>, String> {
        let sql =
            format!("SELECT {SELECT_TASK_COLS} FROM tasks WHERE id = $1 AND organisation_id = $2");
        let row = self
            .client
            .lock()
            .unwrap()
            .query_opt(&sql, &[&task_id, &org_id])
            .map_err(|e| e.to_string())?;
        Ok(row.as_ref().map(Self::row_to_task))
    }

    fn delete(&self, org_id: &str, task_id: &str) -> Result<bool, String> {
        let affected = self
            .client
            .lock()
            .unwrap()
            .execute(
                "DELETE FROM tasks WHERE id = $1 AND organisation_id = $2",
                &[&task_id, &org_id],
            )
            .map_err(|e| e.to_string())?;
        Ok(affected > 0)
    }
}

pub struct MemoryTaskStore {
    tasks: Mutex<Vec<Task>>,
}

impl Default for MemoryTaskStore {
    fn default() -> Self {
        Self::new()
    }
}

impl MemoryTaskStore {
    pub fn new() -> Self {
        Self {
            tasks: Mutex::new(Vec::new()),
        }
    }
}

impl TaskStore for MemoryTaskStore {
    fn storage_name(&self) -> &'static str {
        "memory"
    }

    fn list(&self, org_id: &str) -> Result<Vec<Task>, String> {
        let mut out: Vec<Task> = self
            .tasks
            .lock()
            .unwrap()
            .iter()
            .filter(|t| t.organisation_id == org_id)
            .cloned()
            .collect();
        out.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        Ok(out)
    }

    fn create(&self, task: Task) -> Result<Task, String> {
        self.tasks.lock().unwrap().push(task.clone());
        Ok(task)
    }

    fn create_missing(&self, tasks: Vec<Task>) -> Result<(), String> {
        let mut guard = self.tasks.lock().unwrap();
        for task in tasks {
            if !guard.iter().any(|stored| stored.id == task.id) {
                guard.push(task);
            }
        }
        Ok(())
    }

    fn delete_imported(&self, org_id: &str, import_id: &str) -> Result<(), String> {
        let prefix = imported_task_prefix(import_id);
        self.tasks
            .lock()
            .unwrap()
            .retain(|t| t.organisation_id != org_id || !t.id.starts_with(&prefix));
        Ok(())
    }

    fn update(
        &self,
        org_id: &str,
        task_id: &str,
        patch: &TaskPatch,
    ) -> Result<Option<Task>, String> {
        let mut guard = self.tasks.lock().unwrap();
        let Some(task) = guard
            .iter_mut()
            .find(|t| t.id == task_id && t.organisation_id == org_id)
        else {
            return Ok(None);
        };
        if let Some(title) = &patch.title {
            task.title = title.clone();
        }
        if let Some(completed) = patch.completed {
            task.completed = completed;
        }
        task.updated_at = now_rfc3339();
        Ok(Some(task.clone()))
    }

    fn toggle_complete(&self, org_id: &str, task_id: &str) -> Result<Option<Task>, String> {
        let mut guard = self.tasks.lock().unwrap();
        let Some(task) = guard
            .iter_mut()
            .find(|t| t.id == task_id && t.organisation_id == org_id)
        else {
            return Ok(None);
        };
        task.completed = !task.completed;
        task.updated_at = now_rfc3339();
        Ok(Some(task.clone()))
    }

    fn set_attachment(
        &self,
        org_id: &str,
        task_id: &str,
        file_id: &str,
        filename: &str,
    ) -> Result<Option<Task>, String> {
        let mut guard = self.tasks.lock().unwrap();
        let Some(task) = guard
            .iter_mut()
            .find(|t| t.id == task_id && t.organisation_id == org_id)
        else {
            return Ok(None);
        };
        task.attachment_file_id = Some(file_id.to_owned());
        task.attachment_filename = Some(filename.to_owned());
        task.updated_at = now_rfc3339();
        Ok(Some(task.clone()))
    }

    fn get(&self, org_id: &str, task_id: &str) -> Result<Option<Task>, String> {
        Ok(self
            .tasks
            .lock()
            .unwrap()
            .iter()
            .find(|t| t.id == task_id && t.organisation_id == org_id)
            .cloned())
    }

    fn delete(&self, org_id: &str, task_id: &str) -> Result<bool, String> {
        let mut guard = self.tasks.lock().unwrap();
        let before = guard.len();
        guard.retain(|t| !(t.id == task_id && t.organisation_id == org_id));
        Ok(guard.len() < before)
    }
}

fn now_rfc3339() -> String {
    let dur = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let total_secs = dur.as_secs() as i64;
    let millis = dur.subsec_millis();
    let days = total_secs.div_euclid(86_400);
    let secs_of_day = total_secs.rem_euclid(86_400);
    let (year, month, day) = civil_from_days(days);
    let hour = secs_of_day / 3600;
    let minute = (secs_of_day % 3600) / 60;
    let second = secs_of_day % 60;
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{millis:03}Z")
}

fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = (if mp < 10 { mp + 3 } else { mp - 9 }) as u32;
    let year = y + i64::from(m <= 2);
    (year, m, d)
}

fn new_task_id() -> String {
    static SEQ: AtomicU64 = AtomicU64::new(1);
    let seq = SEQ.fetch_add(1, Ordering::Relaxed);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let mut hasher = RandomState::new().build_hasher();
    hasher.write_u128(nanos);
    hasher.write_u64(seq);
    hasher.write_u32(std::process::id());
    format!("task-{:016x}-{seq}", hasher.finish())
}

pub struct TaskApp {
    client: CustdClient,
    verifier: ApplicationTokenVerifier,
    gateway: AppUserGateway,
    store: Arc<dyn TaskStore>,
}

/// Answers the web app's Custd screens, and turns imported rows into tasks.
fn create_gateway(
    client: &CustdClient,
    store: &Arc<dyn TaskStore>,
) -> custd_sdk::Result<AppUserGateway> {
    let committed_store = Arc::clone(store);
    let undone_store = Arc::clone(store);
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
                    .map(|row| imported_task(principal, import_id, row))
                    .collect();
                Ok(committed_store.create_missing(tasks)?)
            })),
            on_undone: Some(Arc::new(move |principal, import_id| {
                Ok(undone_store.delete_imported(&principal.organisation_id, import_id)?)
            })),
            ..AppUserGatewayImports::default()
        },
    )
}

fn imported_task(
    principal: &ApplicationPrincipal,
    import_id: &str,
    row: &AppUserImportedRow,
) -> Task {
    let title = row.values.get("title").and_then(Value::as_str);
    let now = now_rfc3339();
    Task {
        id: format!("{}{}", imported_task_prefix(import_id), row.row_number),
        organisation_id: principal.organisation_id.clone(),
        title: title.unwrap_or_default().trim().to_owned(),
        completed: false,
        attachment_file_id: None,
        attachment_filename: None,
        created_by: principal.subject.clone(),
        created_at: now.clone(),
        updated_at: now,
    }
}

fn bearer_token(auth_header: &str) -> &str {
    auth_header
        .get(..7)
        .filter(|prefix| prefix.eq_ignore_ascii_case("Bearer "))
        .map_or("", |_| auth_header[7..].trim())
}

impl TaskApp {
    pub fn from_environment() -> Result<Self, String> {
        let client = CustdClient::from_environment().map_err(|e| format!("custd env: {e}"))?;
        let store: Arc<dyn TaskStore> = match std::env::var("DATABASE_URL") {
            Ok(dsn) if !dsn.trim().is_empty() => Arc::new(PostgresTaskStore::connect(dsn.trim())?),
            _ => Arc::new(MemoryTaskStore::new()),
        };
        Self::new(client, store)
    }

    pub fn new(client: CustdClient, store: Arc<dyn TaskStore>) -> Result<Self, String> {
        let verifier = client
            .app()
            .verifier()
            .map_err(|e| format!("custd verifier: {e}"))?;
        let gateway = create_gateway(&client, &store).map_err(|e| format!("custd gateway: {e}"))?;
        Ok(Self {
            client,
            verifier,
            gateway,
            store,
        })
    }

    pub fn storage_name(&self) -> &'static str {
        self.store.storage_name()
    }

    pub fn verify_bearer(&self, auth_header: &str) -> custd_sdk::Result<ApplicationPrincipal> {
        self.verifier
            .verify(bearer_token(auth_header))
            .map_err(custd_sdk::Error::from)
    }

    /// Emails a task reminder through Custd. It needs no template: Custd sends the title and body.
    pub fn send_task_reminder(
        &self,
        task: &Task,
        recipient_email: &str,
    ) -> Result<NotifyResult, String> {
        let sent = self
            .client
            .app()
            .inbox()
            .notify(&NotifyRequest {
                source_key: format!("task-reminder:{}:{recipient_email}", task.id),
                event_key: "task.reminder".to_owned(),
                // The address may belong to someone without an account, so it stands in for the person.
                recipient_subject: recipient_email.to_owned(),
                recipient_email: Some(recipient_email.to_owned()),
                preferred_channels: vec!["email".to_owned()],
                title: format!("Reminder: {}", task.title),
                body: format!("The task \"{}\" is waiting for you.", task.title),
                ..NotifyRequest::default()
            })
            .map_err(|e| e.to_string())?;
        if sent.chosen_channel.as_deref() != Some("email") {
            return Err(format!("reminder was not sent: {}", sent.status));
        }
        Ok(sent)
    }

    /// Answers a request under the gateway's prefix, or returns `None` for the app's own paths.
    fn handle_custd(
        &self,
        method: &str,
        url: &str,
        headers: &[(String, String)],
        body: &[u8],
    ) -> Option<AppUserGatewayResponse> {
        let (path, query) = url.split_once('?').unwrap_or((url, ""));
        let path = path
            .strip_prefix(APP_USER_GATEWAY_PREFIX)
            .filter(|rest| rest.starts_with('/'))?;
        let bearer_token = bearer_token(header_value(headers, "authorization").unwrap_or(""));
        Some(self.gateway.handle(&AppUserGatewayRequest {
            method,
            path,
            query,
            body,
            bearer_token,
        }))
    }

    pub fn handle_request(
        &self,
        method: &str,
        raw_path: &str,
        headers: &[(String, String)],
        body: &[u8],
    ) -> (u16, Option<Value>) {
        let path = raw_path.split('?').next().unwrap_or(raw_path);
        if method == "GET" && path == "/healthz" {
            return (
                200,
                Some(json!({ "ok": true, "storage": self.store.storage_name() })),
            );
        }

        let auth = header_value(headers, "authorization").unwrap_or("");
        let Ok(principal) = self.verify_bearer(auth) else {
            return (401, Some(json!({ "error": "unauthorized" })));
        };

        if method == "GET" && path == "/api/me" {
            return (
                200,
                Some(json!({
                    "subject": principal.subject,
                    "organisationId": principal.organisation_id,
                    "role": principal.role,
                    "roles": principal.roles,
                })),
            );
        }

        if path == "/api/tasks" {
            return match method {
                "GET" => match self.store.list(&principal.organisation_id) {
                    Ok(tasks) => (200, Some(json!({ "tasks": tasks }))),
                    Err(_) => (500, Some(json!({ "error": "store_error" }))),
                },
                "POST" => self.handle_create_task(&principal, body),
                _ => (404, Some(json!({ "error": "not_found" }))),
            };
        }

        let Some(rest) = path.strip_prefix("/api/tasks/") else {
            return (404, Some(json!({ "error": "not_found" })));
        };
        let parts: Vec<&str> = rest.split('/').collect();
        match (method, parts.as_slice()) {
            ("PATCH", [task_id]) if !task_id.is_empty() => {
                self.handle_patch_task(&principal, task_id, body)
            }
            ("DELETE", [task_id]) if !task_id.is_empty() => {
                self.handle_delete_task(&principal, task_id)
            }
            ("POST", [task_id, "complete"]) if !task_id.is_empty() => {
                match self
                    .store
                    .toggle_complete(&principal.organisation_id, task_id)
                {
                    Ok(Some(task)) => (200, Some(json!({ "task": task }))),
                    Ok(None) => (404, Some(json!({ "error": "not_found" }))),
                    Err(_) => (500, Some(json!({ "error": "store_error" }))),
                }
            }
            ("POST", [task_id, "attachment"]) if !task_id.is_empty() => {
                self.handle_upload_attachment(&principal, task_id, headers, body)
            }
            ("GET", [task_id, "attachment"]) if !task_id.is_empty() => {
                self.handle_download_attachment(&principal, task_id)
            }
            ("POST", [task_id, "remind"]) if !task_id.is_empty() => {
                self.handle_remind_task(&principal, task_id, body)
            }
            ("POST", [task_id, "notify"]) if !task_id.is_empty() => {
                self.handle_notify_task(&principal, task_id, body)
            }
            _ => (404, Some(json!({ "error": "not_found" }))),
        }
    }

    fn handle_create_task(
        &self,
        principal: &ApplicationPrincipal,
        body: &[u8],
    ) -> (u16, Option<Value>) {
        #[derive(Deserialize)]
        struct CreateBody {
            title: Option<String>,
        }
        let Ok(parsed) = serde_json::from_slice::<CreateBody>(body) else {
            return (400, Some(json!({ "error": "title_required" })));
        };
        let title = parsed.title.unwrap_or_default().trim().to_owned();
        if title.is_empty() {
            return (400, Some(json!({ "error": "title_required" })));
        }
        let now = now_rfc3339();
        let task = Task {
            id: new_task_id(),
            organisation_id: principal.organisation_id.clone(),
            title,
            completed: false,
            attachment_file_id: None,
            attachment_filename: None,
            created_by: principal.subject.clone(),
            created_at: now.clone(),
            updated_at: now,
        };
        match self.store.create(task) {
            Ok(created) => (201, Some(json!({ "task": created }))),
            Err(_) => (500, Some(json!({ "error": "store_error" }))),
        }
    }

    fn handle_patch_task(
        &self,
        principal: &ApplicationPrincipal,
        task_id: &str,
        body: &[u8],
    ) -> (u16, Option<Value>) {
        let Ok(mut patch) = serde_json::from_slice::<TaskPatch>(body) else {
            return (400, Some(json!({ "error": "invalid_json" })));
        };
        if let Some(title) = patch.title.as_ref() {
            let trimmed = title.trim().to_owned();
            if trimmed.is_empty() {
                return (400, Some(json!({ "error": "title_required" })));
            }
            patch.title = Some(trimmed);
        }
        match self
            .store
            .update(&principal.organisation_id, task_id, &patch)
        {
            Ok(Some(task)) => (200, Some(json!({ "task": task }))),
            Ok(None) => (404, Some(json!({ "error": "not_found" }))),
            Err(_) => (500, Some(json!({ "error": "store_error" }))),
        }
    }

    fn handle_delete_task(
        &self,
        principal: &ApplicationPrincipal,
        task_id: &str,
    ) -> (u16, Option<Value>) {
        if !is_admin(principal) {
            return (403, Some(json!({ "error": "administrator_required" })));
        }
        match self.store.delete(&principal.organisation_id, task_id) {
            Ok(true) => (204, None),
            Ok(false) => (404, Some(json!({ "error": "not_found" }))),
            Err(_) => (500, Some(json!({ "error": "store_error" }))),
        }
    }

    fn handle_upload_attachment(
        &self,
        principal: &ApplicationPrincipal,
        task_id: &str,
        headers: &[(String, String)],
        body: &[u8],
    ) -> (u16, Option<Value>) {
        match self.store.get(&principal.organisation_id, task_id) {
            Ok(Some(_)) => {}
            Ok(None) => return (404, Some(json!({ "error": "not_found" }))),
            Err(_) => return (500, Some(json!({ "error": "store_error" }))),
        }
        let Ok((filename, content_type, data)) = parse_attachment(headers, body) else {
            return (400, Some(json!({ "error": "invalid_attachment" })));
        };
        let uploaded = match self.client.app().files().upload(
            &principal.organisation_id,
            &data,
            &AppFileUploadOptions {
                profile: Some("document"),
                filename: Some(&filename),
                declared_content_type: Some(&content_type),
                idempotency_key: None,
                content_sha256: None,
            },
        ) {
            Ok(res) => res,
            Err(_) => return (502, Some(json!({ "error": "upload_failed" }))),
        };
        match self.store.set_attachment(
            &principal.organisation_id,
            task_id,
            &uploaded.file_id,
            &uploaded.original_filename,
        ) {
            Ok(Some(task)) => (200, Some(json!({ "task": task }))),
            Ok(None) => (404, Some(json!({ "error": "not_found" }))),
            Err(_) => (500, Some(json!({ "error": "store_error" }))),
        }
    }

    fn handle_download_attachment(
        &self,
        principal: &ApplicationPrincipal,
        task_id: &str,
    ) -> (u16, Option<Value>) {
        let file_id = match self.store.get(&principal.organisation_id, task_id) {
            Ok(Some(task)) => match task.attachment_file_id {
                Some(id) if !id.is_empty() => id,
                _ => return (404, Some(json!({ "error": "not_found" }))),
            },
            Ok(None) => return (404, Some(json!({ "error": "not_found" }))),
            Err(_) => return (500, Some(json!({ "error": "store_error" }))),
        };
        match self.client.app().files().create_download_grant(
            &principal.organisation_id,
            &file_id,
            &AppFileGrantRequest {
                disposition: "attachment".to_owned(),
                ttl_seconds: 300,
            },
        ) {
            Ok(grant) => (200, Some(json!({ "downloadUrl": grant.download_url }))),
            Err(_) => (502, Some(json!({ "error": "grant_failed" }))),
        }
    }

    fn handle_remind_task(
        &self,
        principal: &ApplicationPrincipal,
        task_id: &str,
        body: &[u8],
    ) -> (u16, Option<Value>) {
        let task = match self.store.get(&principal.organisation_id, task_id) {
            Ok(Some(t)) => t,
            Ok(None) => return (404, Some(json!({ "error": "not_found" }))),
            Err(_) => return (500, Some(json!({ "error": "store_error" }))),
        };
        let Some(recipient) = parse_recipient_email(body) else {
            return (400, Some(json!({ "error": "recipient_email_required" })));
        };
        match self.send_task_reminder(&task, &recipient) {
            Ok(res) => (200, Some(json!({ "notificationId": res.notification_id }))),
            Err(_) => (502, Some(json!({ "error": "notify_failed" }))),
        }
    }

    fn handle_notify_task(
        &self,
        principal: &ApplicationPrincipal,
        task_id: &str,
        body: &[u8],
    ) -> (u16, Option<Value>) {
        if !is_admin(principal) {
            return (403, Some(json!({ "error": "administrator_required" })));
        }
        let task = match self.store.get(&principal.organisation_id, task_id) {
            Ok(Some(t)) => t,
            Ok(None) => return (404, Some(json!({ "error": "not_found" }))),
            Err(_) => return (500, Some(json!({ "error": "store_error" }))),
        };
        let Some(recipient) = parse_recipient_email(body) else {
            return (400, Some(json!({ "error": "recipient_email_required" })));
        };
        match self.send_task_reminder(&task, &recipient) {
            Ok(res) => (
                202,
                Some(json!({
                    "status": res.status,
                    "notificationId": res.notification_id,
                })),
            ),
            Err(_) => (502, Some(json!({ "error": "notify_failed" }))),
        }
    }
}

fn is_admin(principal: &ApplicationPrincipal) -> bool {
    principal.role == "administrator" || principal.roles.iter().any(|r| r == "administrator")
}

fn header_value<'a>(headers: &'a [(String, String)], name: &str) -> Option<&'a str> {
    headers
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(name))
        .map(|(_, v)| v.as_str())
}

fn parse_recipient_email(body: &[u8]) -> Option<String> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Body {
        recipient_email: Option<String>,
    }
    let parsed = serde_json::from_slice::<Body>(body).ok()?;
    let email = parsed.recipient_email?.trim().to_owned();
    if email.is_empty() { None } else { Some(email) }
}

fn parse_attachment(
    headers: &[(String, String)],
    body: &[u8],
) -> Result<(String, String, Vec<u8>), ()> {
    let req_ct = header_value(headers, "content-type")
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    if req_ct == "application/json" {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct JsonAttachment {
            filename: Option<String>,
            content_type: Option<String>,
            content_base64: Option<String>,
        }
        let parsed = serde_json::from_slice::<JsonAttachment>(body).map_err(|_| ())?;
        let b64 = parsed.content_base64.unwrap_or_default();
        let b64_trimmed = b64.trim();
        if b64_trimmed.is_empty() {
            return Err(());
        }
        let data = BASE64_STANDARD.decode(b64_trimmed).map_err(|_| ())?;
        let filename = parsed.filename.unwrap_or_default().trim().to_owned();
        let content_type = parsed.content_type.unwrap_or_default().trim().to_owned();
        Ok((
            if filename.is_empty() {
                "attachment.bin".to_owned()
            } else {
                filename
            },
            if content_type.is_empty() {
                "application/octet-stream".to_owned()
            } else {
                content_type
            },
            data,
        ))
    } else {
        let filename = header_value(headers, "x-filename")
            .unwrap_or("")
            .trim()
            .to_owned();
        let content_type = header_value(headers, "content-type")
            .unwrap_or("")
            .trim()
            .to_owned();
        Ok((
            if filename.is_empty() {
                "attachment.bin".to_owned()
            } else {
                filename
            },
            if content_type.is_empty() {
                "application/octet-stream".to_owned()
            } else {
                content_type
            },
            body.to_vec(),
        ))
    }
}

fn serve_request(app: &TaskApp, mut req: tiny_http::Request) {
    let method = req.method().as_str().to_owned();
    let url = req.url().to_owned();
    let headers: Vec<(String, String)> = req
        .headers()
        .iter()
        .map(|h| {
            (
                h.field.as_str().as_str().to_owned(),
                h.value.as_str().to_owned(),
            )
        })
        .collect();
    let mut body = Vec::new();
    // One byte past the largest import, so the gateway can refuse a body that is too large.
    let _ = req.as_reader().take((10 << 20) + 1).read_to_end(&mut body);

    if let Some(answer) = app.handle_custd(&method, &url, &headers, &body) {
        let mut response =
            tiny_http::Response::from_data(answer.body).with_status_code(answer.status);
        for (name, value) in AppUserGatewayResponse::HEADERS {
            response.add_header(tiny_http::Header::from_bytes(name, value).unwrap());
        }
        let _ = req.respond(response);
        return;
    }

    let (status, payload) = app.handle_request(&method, &url, &headers, &body);
    match payload {
        Some(val) => {
            let json_bytes = serde_json::to_vec(&val).unwrap_or_else(|_| b"{}".to_vec());
            let ct = tiny_http::Header::from_bytes("Content-Type", "application/json").unwrap();
            let _ = req.respond(
                tiny_http::Response::from_data(json_bytes)
                    .with_status_code(status)
                    .with_header(ct),
            );
        }
        None => {
            let _ = req.respond(tiny_http::Response::empty(status));
        }
    }
}

fn main() {
    let app = Arc::new(
        TaskApp::from_environment().expect("failed to initialize app-starter Rust server"),
    );
    let port = std::env::var("PORT")
        .ok()
        .filter(|p| !p.trim().is_empty())
        .unwrap_or_else(|| "8080".to_owned());
    let addr = format!("0.0.0.0:{port}");
    let server = tiny_http::Server::http(&addr).expect("failed to bind HTTP server");
    println!(
        "app-starter Rust server listening on {addr} (storage={})",
        app.storage_name()
    );
    for request in server.incoming_requests() {
        let app = Arc::clone(&app);
        std::thread::spawn(move || serve_request(&app, request));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use custd_sdk::testing::{FakeCustd, FakeTokenOptions};
    use std::io::Write;
    use std::net::TcpStream;

    fn send_http(
        port: u16,
        method: &str,
        path: &str,
        headers: &[(&str, &str)],
        body: Option<&str>,
    ) -> (u16, String) {
        let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
        let body_bytes = body.unwrap_or("").as_bytes();
        let mut raw =
            format!("{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n");
        for (k, v) in headers {
            raw.push_str(&format!("{k}: {v}\r\n"));
        }
        if !body_bytes.is_empty() {
            raw.push_str(&format!("Content-Length: {}\r\n", body_bytes.len()));
        }
        raw.push_str("\r\n");
        stream.write_all(raw.as_bytes()).unwrap();
        if !body_bytes.is_empty() {
            stream.write_all(body_bytes).unwrap();
        }
        let mut resp = String::new();
        stream.read_to_string(&mut resp).unwrap();
        let (head, resp_body) = resp.split_once("\r\n\r\n").unwrap();
        let status: u16 = head
            .lines()
            .next()
            .unwrap()
            .split_whitespace()
            .nth(1)
            .unwrap()
            .parse()
            .unwrap();
        (status, resp_body.to_owned())
    }

    #[test]
    fn http_tasks_lifecycle_org_isolation_files_and_email_with_fake_custd() {
        let fake = FakeCustd::new();
        let app = Arc::new(TaskApp::new(fake.client(), Arc::new(MemoryTaskStore::new())).unwrap());
        let server = Arc::new(tiny_http::Server::http("127.0.0.1:0").unwrap());
        let port = server.server_addr().to_ip().unwrap().port();
        let server_bg = Arc::clone(&server);
        let app_bg = Arc::clone(&app);
        std::thread::spawn(move || {
            for req in server_bg.incoming_requests() {
                serve_request(&app_bg, req);
            }
        });

        let (health_status, health_body) = send_http(port, "GET", "/healthz", &[], None);
        assert_eq!(health_status, 200);
        let health: Value = serde_json::from_str(&health_body).unwrap();
        assert_eq!(health, json!({ "ok": true, "storage": "memory" }));

        let admin_a = fake.mint_token(&FakeTokenOptions {
            subject: "user-alpha".to_owned(),
            organisation_id: "org-alpha".to_owned(),
            role: "administrator".to_owned(),
            roles: vec!["administrator".to_owned()],
            ..FakeTokenOptions::default()
        });
        let member_b = fake.mint_token(&FakeTokenOptions {
            subject: "user-beta".to_owned(),
            organisation_id: "org-beta".to_owned(),
            role: "member".to_owned(),
            roles: vec!["member".to_owned()],
            ..FakeTokenOptions::default()
        });

        let auth_a = format!("Bearer {admin_a}");
        let auth_b = format!("Bearer {member_b}");

        let (create_status, create_body) = send_http(
            port,
            "POST",
            "/api/tasks",
            &[
                ("Authorization", &auth_a),
                ("Content-Type", "application/json"),
            ],
            Some(r#"{"title":"Verify starter"}"#),
        );
        assert_eq!(create_status, 201);
        let created: Value = serde_json::from_str(&create_body).unwrap();
        let task_id = created["task"]["id"].as_str().unwrap().to_owned();

        let (patch_status, patch_body) = send_http(
            port,
            "PATCH",
            &format!("/api/tasks/{task_id}"),
            &[
                ("Authorization", &auth_a),
                ("Content-Type", "application/json"),
            ],
            Some(r#"{"completed":true,"title":"Verified starter"}"#),
        );
        assert_eq!(patch_status, 200);
        let patched: Value = serde_json::from_str(&patch_body).unwrap();
        assert_eq!(patched["task"]["completed"], json!(true));
        assert_eq!(patched["task"]["title"], json!("Verified starter"));

        let (cross_patch_status, _) = send_http(
            port,
            "PATCH",
            &format!("/api/tasks/{task_id}"),
            &[
                ("Authorization", &auth_b),
                ("Content-Type", "application/json"),
            ],
            Some(r#"{"completed":false}"#),
        );
        assert_eq!(cross_patch_status, 404);

        let att_payload = json!({
            "filename": "check.txt",
            "contentType": "text/plain",
            "contentBase64": BASE64_STANDARD.encode(b"ok"),
        })
        .to_string();
        let (att_status, att_body) = send_http(
            port,
            "POST",
            &format!("/api/tasks/{task_id}/attachment"),
            &[
                ("Authorization", &auth_a),
                ("Content-Type", "application/json"),
            ],
            Some(&att_payload),
        );
        assert_eq!(att_status, 200);
        let attached: Value = serde_json::from_str(&att_body).unwrap();
        assert_eq!(attached["task"]["attachmentFilename"], json!("check.txt"));
        assert!(attached["task"]["attachmentFileId"].as_str().is_some());

        let (remind_status, remind_body) = send_http(
            port,
            "POST",
            &format!("/api/tasks/{task_id}/remind"),
            &[
                ("Authorization", &auth_a),
                ("Content-Type", "application/json"),
            ],
            Some(r#"{"recipientEmail":"ops@alpha.test"}"#),
        );
        assert_eq!(remind_status, 200);
        let reminded: Value = serde_json::from_str(&remind_body).unwrap();
        assert!(!reminded["notificationId"].as_str().unwrap_or("").is_empty());

        // Org B cannot see Org A's tasks or send admin notifications.
        let (list_b_status, list_b_body) = send_http(
            port,
            "GET",
            "/api/tasks",
            &[("Authorization", &auth_b)],
            None,
        );
        assert_eq!(list_b_status, 200);
        let list_b: Value = serde_json::from_str(&list_b_body).unwrap();
        assert_eq!(list_b["tasks"].as_array().unwrap().len(), 0);

        let (notify_b_status, _) = send_http(
            port,
            "POST",
            &format!("/api/tasks/{task_id}/notify"),
            &[
                ("Authorization", &auth_b),
                ("Content-Type", "application/json"),
            ],
            Some(r#"{"recipientEmail":"ops@beta.test"}"#),
        );
        assert_eq!(notify_b_status, 403);

        server.unblock();
    }

    #[test]
    fn imported_rows_become_tasks_once_and_undo_removes_them() {
        let fake = FakeCustd::new();
        let app = TaskApp::new(fake.client(), Arc::new(MemoryTaskStore::new())).unwrap();
        let token = fake.mint_token(&FakeTokenOptions {
            subject: "user-alpha".to_owned(),
            organisation_id: "org-alpha".to_owned(),
            role: "member".to_owned(),
            roles: vec!["member".to_owned()],
            ..FakeTokenOptions::default()
        });
        let headers = [("Authorization".to_owned(), format!("Bearer {token}"))];
        let custd = |path: &str, body: Value| -> Value {
            let url = format!("/api/custd/csv-imports{path}");
            let answer = app
                .handle_custd("POST", &url, &headers, body.to_string().as_bytes())
                .unwrap();
            assert!(answer.status < 400, "{path}: {}", answer.status);
            serde_json::from_slice(&answer.body).unwrap()
        };
        let titles = || -> Vec<String> {
            let tasks = app.store.list("org-alpha").unwrap();
            assert!(tasks.iter().all(|task| task.created_by == "user-alpha"));
            let mut titles: Vec<_> = tasks.into_iter().map(|task| task.title).collect();
            titles.sort();
            titles
        };

        let created = custd(
            "",
            json!({ "filename": "t.csv", "csvContent": "title\nPack boxes\nCall the bank\n" }),
        );
        let import_id = created["importId"].as_str().unwrap();
        for _ in 0..2 {
            custd(
                &format!("/{import_id}/commit"),
                json!({ "skipInvalid": true }),
            );
        }
        assert_eq!(titles(), ["Call the bank", "Pack boxes"]);

        custd(&format!("/{import_id}/undo"), json!({}));
        assert!(titles().is_empty());
    }

    #[test]
    fn postgres_task_store_integration() {
        let Ok(dsn) = std::env::var("TEST_DATABASE_URL") else {
            return;
        };
        if dsn.trim().is_empty() {
            return;
        }
        let migration_sql = std::fs::read_to_string("../../migrations/001_tasks.sql").unwrap();
        let mut setup = postgres::Client::connect(dsn.trim(), postgres::NoTls).unwrap();
        setup.batch_execute(&migration_sql).unwrap();

        let store = PostgresTaskStore::connect(dsn.trim()).unwrap();
        let task_id = new_task_id();
        let now = now_rfc3339();
        let created = store
            .create(Task {
                id: task_id.clone(),
                organisation_id: "org-pg-rust-a".to_owned(),
                title: "Persist from Rust".to_owned(),
                completed: false,
                attachment_file_id: None,
                attachment_filename: None,
                created_by: "user-rust".to_owned(),
                created_at: now.clone(),
                updated_at: now,
            })
            .unwrap();
        assert_eq!(created.id, task_id);

        let updated = store
            .update(
                "org-pg-rust-a",
                &task_id,
                &TaskPatch {
                    title: Some("Updated from Rust".to_owned()),
                    completed: Some(true),
                },
            )
            .unwrap()
            .unwrap();
        assert!(updated.completed);
        assert_eq!(updated.title, "Updated from Rust");

        assert!(store.get("org-pg-rust-b", &task_id).unwrap().is_none());
        assert!(
            store
                .update(
                    "org-pg-rust-b",
                    &task_id,
                    &TaskPatch {
                        title: None,
                        completed: Some(false),
                    },
                )
                .unwrap()
                .is_none()
        );

        let attached = store
            .set_attachment("org-pg-rust-a", &task_id, "file-rust-1", "proof.txt")
            .unwrap()
            .unwrap();
        assert_eq!(attached.attachment_file_id.as_deref(), Some("file-rust-1"));
        assert_eq!(attached.attachment_filename.as_deref(), Some("proof.txt"));

        assert!(store.delete("org-pg-rust-a", &task_id).unwrap());

        let imported = Task {
            id: format!("{}1", imported_task_prefix("pg-rust")),
            ..attached
        };
        for _ in 0..2 {
            store.create_missing(vec![imported.clone()]).unwrap();
        }
        store.delete_imported("org-pg-rust-b", "pg-rust").unwrap();
        assert!(store.get("org-pg-rust-a", &imported.id).unwrap().is_some());
        store.delete_imported("org-pg-rust-a", "pg-rust").unwrap();
        assert!(store.get("org-pg-rust-a", &imported.id).unwrap().is_none());
    }
}
