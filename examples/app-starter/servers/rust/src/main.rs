use std::collections::BTreeMap;
use std::sync::Mutex;

use custd_sdk::{
    AppFileGrantRequest, AppFileUploadOptions, AppNotificationSendRequest,
    AppNotificationSendResult, ApplicationPrincipal, CustdClient,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub organisation_id: String,
    pub title: String,
    pub completed: bool,
    pub attachment_file_id: Option<String>,
    pub attachment_filename: Option<String>,
    pub created_by: String,
}

pub struct TaskApp {
    client: CustdClient,
    tasks: Mutex<Vec<Task>>,
    seq: Mutex<u64>,
}

impl TaskApp {
    pub fn from_environment() -> custd_sdk::Result<Self> {
        Ok(Self::new(CustdClient::from_environment()?))
    }

    pub fn new(client: CustdClient) -> Self {
        Self {
            client,
            tasks: Mutex::new(Vec::new()),
            seq: Mutex::new(0),
        }
    }

    pub fn verify_bearer(&self, auth_header: &str) -> custd_sdk::Result<ApplicationPrincipal> {
        let token = auth_header.strip_prefix("Bearer ").unwrap_or("").trim();
        self.client
            .app()
            .verifier()?
            .verify(token)
            .map_err(custd_sdk::Error::from)
    }

    pub fn list_tasks(&self, principal: &ApplicationPrincipal) -> Vec<Task> {
        self.tasks
            .lock()
            .unwrap()
            .iter()
            .filter(|t| t.organisation_id == principal.organisation_id)
            .cloned()
            .collect()
    }

    pub fn create_task(&self, principal: &ApplicationPrincipal, title: &str) -> Task {
        let mut seq = self.seq.lock().unwrap();
        *seq += 1;
        let task = Task {
            id: format!("task-{}", *seq),
            organisation_id: principal.organisation_id.clone(),
            title: title.trim().to_owned(),
            completed: false,
            attachment_file_id: None,
            attachment_filename: None,
            created_by: principal.subject.clone(),
        };
        self.tasks.lock().unwrap().push(task.clone());
        task
    }

    pub fn attach_file(
        &self,
        principal: &ApplicationPrincipal,
        task_id: &str,
        filename: &str,
        content_type: &str,
        bytes: &[u8],
    ) -> Result<Task, String> {
        let uploaded = self
            .client
            .app()
            .files()
            .upload(
                &principal.organisation_id,
                bytes,
                &AppFileUploadOptions {
                    profile: Some("document"),
                    filename: Some(filename),
                    declared_content_type: Some(content_type),
                    idempotency_key: None,
                    content_sha256: None,
                },
            )
            .map_err(|e| e.to_string())?;
        let mut guard = self.tasks.lock().unwrap();
        let task = guard
            .iter_mut()
            .find(|t| t.id == task_id && t.organisation_id == principal.organisation_id)
            .ok_or_else(|| "not_found".to_owned())?;
        task.attachment_file_id = Some(uploaded.file_id);
        task.attachment_filename = Some(uploaded.original_filename);
        Ok(task.clone())
    }

    pub fn download_url(
        &self,
        principal: &ApplicationPrincipal,
        task_id: &str,
    ) -> Result<String, String> {
        let file_id = self
            .tasks
            .lock()
            .unwrap()
            .iter()
            .find(|t| t.id == task_id && t.organisation_id == principal.organisation_id)
            .and_then(|t| t.attachment_file_id.clone())
            .ok_or_else(|| "not_found".to_owned())?;
        let grant = self
            .client
            .app()
            .files()
            .create_download_grant(
                &principal.organisation_id,
                &file_id,
                &AppFileGrantRequest {
                    disposition: "attachment".to_owned(),
                    ttl_seconds: 300,
                },
            )
            .map_err(|e| e.to_string())?;
        Ok(grant.download_url)
    }

    /// Sends a task reminder email via Custd in fewer than 10 lines.
    pub fn send_task_reminder(
        &self,
        principal: &ApplicationPrincipal,
        task_id: &str,
        recipient_email: &str,
    ) -> Result<AppNotificationSendResult, String> {
        if principal.role != "administrator" && !principal.roles.iter().any(|r| r == "administrator") {
            return Err("administrator_required".to_owned());
        }
        let task = self
            .list_tasks(principal)
            .into_iter()
            .find(|t| t.id == task_id)
            .ok_or_else(|| "not_found".to_owned())?;
        let env_id = self.client.app().environment_id().unwrap_or_default().to_owned();
        self.client
            .app()
            .notifications()
            .send(
                &env_id,
                &AppNotificationSendRequest {
                    template_key: "task_reminder".to_owned(),
                    source_key: format!("task-reminder:{}:{recipient_email}", task.id),
                    recipient_email: Some(recipient_email.to_owned()),
                    variables: Some(BTreeMap::from([("taskTitle".to_owned(), serde_json::json!(task.title))])),
                    ..AppNotificationSendRequest::default()
                },
            )
            .map_err(|e| e.to_string())
    }
}

fn main() {
    let _app = TaskApp::from_environment().expect("Custd environment variables must be set");
    println!("app-starter Rust server initialized");
}

#[cfg(test)]
mod tests {
    use super::*;
    use custd_sdk::testing::{FakeCustd, FakeTokenOptions};

    #[test]
    fn tasks_org_isolation_files_and_email_with_fake_custd() {
        let fake = FakeCustd::new();
        let app = TaskApp::new(fake.client());

        let admin_a = app
            .verify_bearer(&format!(
                "Bearer {}",
                fake.mint_token(&FakeTokenOptions {
                    subject: "user-alpha".to_owned(),
                    organisation_id: "org-alpha".to_owned(),
                    role: "administrator".to_owned(),
                    roles: vec!["administrator".to_owned()],
                    ..FakeTokenOptions::default()
                })
            ))
            .unwrap();
        let member_b = app
            .verify_bearer(&format!(
                "Bearer {}",
                fake.mint_token(&FakeTokenOptions {
                    subject: "user-beta".to_owned(),
                    organisation_id: "org-beta".to_owned(),
                    role: "member".to_owned(),
                    roles: vec!["member".to_owned()],
                    ..FakeTokenOptions::default()
                })
            ))
            .unwrap();

        let task = app.create_task(&admin_a, "Verify starter");
        let attached = app
            .attach_file(&admin_a, &task.id, "check.txt", "text/plain", b"ok")
            .unwrap();
        assert_eq!(attached.attachment_filename.as_deref(), Some("check.txt"));

        let sent = app
            .send_task_reminder(&admin_a, &task.id, "ops@alpha.test")
            .unwrap();
        assert_eq!(sent.source_key, format!("task-reminder:{}:ops@alpha.test", task.id));
        assert_eq!(fake.sent_notifications().len(), 1);

        // Org B cannot see Org A's tasks or send admin reminders.
        assert!(app.list_tasks(&member_b).is_empty());
        assert_eq!(
            app.send_task_reminder(&member_b, &task.id, "ops@beta.test")
                .unwrap_err(),
            "administrator_required"
        );
    }
}
