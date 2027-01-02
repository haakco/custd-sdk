//! The JSON API. Everything under /api/ needs a Custd sign-in.

use std::sync::Arc;

use axum::{
    Extension, Json, Router,
    extract::{Request, State},
    http::{HeaderMap, Method, StatusCode, Uri},
    middleware::{Next, from_fn_with_state},
    response::{IntoResponse, Response},
    routing::{any, get, patch, post},
};
use custd_sdk::{
    AppFileGrantRequest, AppFileUploadOptions, AppUserGateway, AppUserGatewayRequest,
    ApplicationPrincipal, ApplicationTokenVerifier, CustdClient,
};
use serde_json::{Map, Value, json};
use uuid::Uuid;

use crate::{
    custd::{blocking, gateway, send_email},
    requests::{
        Administrator, Cause, JsonObject, RawBody, Refusal, TaskId, bearer_token, filename, header,
    },
    store::{Store, Task, TaskPatch},
    visitor::show_visitor,
};

struct App {
    client: CustdClient,
    sign_ins: Vec<SignIn>,
    store: Arc<Store>,
}

/// Checks the tokens of one audience. Its gateway accepts the same tokens.
struct SignIn {
    verifier: ApplicationTokenVerifier,
    gateway: AppUserGateway,
}

type Shared = State<Arc<App>>;
type Person = Extension<ApplicationPrincipal>;
type Answer = Result<Response, Refusal>;

pub fn router(client: CustdClient, store: Store) -> custd_sdk::Result<Router> {
    let store = Arc::new(store);
    let app = Arc::new(App {
        sign_ins: sign_ins(&client, &store)?,
        client,
        store,
    });
    let api = Router::new()
        .route("/me", get(me))
        .route("/tasks", get(list_tasks).post(create_task))
        .route("/tasks/{id}", patch(change_task).delete(delete_task))
        .route("/tasks/{id}/complete", post(toggle_task))
        .route(
            "/tasks/{id}/attachment",
            get(link_attachment).put(upload_attachment),
        )
        .route("/tasks/{id}/notify", post(send_reminder))
        .route("/custd/{*path}", any(custd_screens))
        .method_not_allowed_fallback(not_found)
        .fallback(not_found)
        .layer(from_fn_with_state(Arc::clone(&app), signed_in));
    Ok(Router::new()
        .route("/healthz", get(health))
        // No sign-in: it answers each caller with that caller's own address.
        .route("/api/visitor", get(show_visitor))
        .nest("/api", api)
        .fallback(not_found)
        .with_state(app))
}

/// Accepts the tokens of the web app and, when the app has them, of its command line tool and desktop app: Custd gives
/// native apps their own audience.
fn sign_ins(client: &CustdClient, store: &Arc<Store>) -> custd_sdk::Result<Vec<SignIn>> {
    let web = client.app();
    let native = client
        .environment()
        .and_then(|env| env.application_native_audience.as_deref())
        .map(str::trim)
        .filter(|audience| !audience.is_empty())
        .map(str::to_owned);
    let mut apps = vec![web.clone()];
    apps.extend(native.map(|audience| web.with_application_audience(audience)));
    apps.into_iter()
        .map(|app| {
            Ok(SignIn {
                verifier: app.verifier()?,
                gateway: gateway(app, store)?,
            })
        })
        .collect()
}

/// Checks the sign-in before anything else, so a stranger's body is never read. Also logs why a request failed.
async fn signed_in(State(app): Shared, mut request: Request, next: Next) -> Answer {
    let token = bearer_token(request.headers()).to_owned();
    let (principal, gateway) = blocking(move || {
        app.sign_ins.iter().find_map(|check| {
            let principal = check.verifier.verify(&token).ok()?;
            Some((principal, check.gateway.clone()))
        })
    })
    .await?
    .ok_or_else(|| Refusal::new(StatusCode::UNAUTHORIZED, "unauthorized"))?;
    request.extensions_mut().insert(principal);
    request.extensions_mut().insert(gateway);

    let line = format!("{} /api{}", request.method(), request.uri().path());
    let response = next.run(request).await;
    if let Some(Cause(cause)) = response.extensions().get() {
        eprintln!("{line}: {cause}");
    }
    Ok(response)
}

async fn not_found() -> Refusal {
    Refusal::not_found()
}

async fn health(State(app): Shared) -> Json<Value> {
    Json(json!({ "ok": true, "storage": app.store.name() }))
}

async fn me(Extension(person): Person) -> Json<Value> {
    Json(json!({
        "subject": person.subject,
        "organisationId": person.organisation_id,
        "role": person.role,
        "roles": person.roles,
    }))
}

async fn list_tasks(State(app): Shared, Extension(person): Person) -> Answer {
    let tasks = app.store.list(&person.organisation_id).await?;
    Ok(Json(json!({ "tasks": tasks })).into_response())
}

async fn create_task(
    State(app): Shared,
    Extension(person): Person,
    JsonObject(body): JsonObject,
) -> Answer {
    let title = read_patch(&body)?
        .title
        .ok_or_else(|| Refusal::bad_request("title_required"))?;
    let task = Task::new(
        format!("task-{}", Uuid::new_v4()),
        &person.organisation_id,
        &title,
        &person.subject,
    );
    app.store.create_missing(vec![task.clone()]).await?;
    Ok((StatusCode::CREATED, Json(json!({ "task": task }))).into_response())
}

async fn change_task(
    State(app): Shared,
    Extension(person): Person,
    TaskId(id): TaskId,
    JsonObject(body): JsonObject,
) -> Answer {
    task_reply(
        app.store
            .update(&person.organisation_id, &id, read_patch(&body)?)
            .await?,
    )
}

async fn toggle_task(State(app): Shared, Extension(person): Person, TaskId(id): TaskId) -> Answer {
    task_reply(
        app.store
            .toggle_complete(&person.organisation_id, &id)
            .await?,
    )
}

async fn delete_task(
    State(app): Shared,
    Administrator(person): Administrator,
    TaskId(id): TaskId,
) -> Answer {
    if !app.store.delete(&person.organisation_id, &id).await? {
        return Err(Refusal::not_found());
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}

/// Stores the request body, whatever its type, as the task's one attachment.
async fn upload_attachment(
    State(app): Shared,
    Extension(person): Person,
    TaskId(id): TaskId,
    headers: HeaderMap,
    RawBody(content): RawBody,
) -> Answer {
    let org_id = person.organisation_id;
    found(app.store.get(&org_id, &id).await?)?;
    let filename = filename(&headers)?;
    if content.is_empty() {
        return Err(Refusal::bad_request("invalid_attachment"));
    }
    let content_type = match header(&headers, "content-type") {
        "" => "application/octet-stream".to_owned(),
        given => given.to_owned(),
    };
    let (files, owner) = (Arc::clone(&app), org_id.clone());
    let stored = blocking(move || {
        files.client.app().files().upload(
            &owner,
            &content,
            &AppFileUploadOptions {
                profile: Some("document"),
                filename: Some(&filename),
                declared_content_type: Some(&content_type),
                idempotency_key: None,
                content_sha256: None,
            },
        )
    })
    .await?
    .map_err(|error| Refusal::failed(StatusCode::BAD_GATEWAY, "upload_failed", error))?;
    task_reply(
        app.store
            .set_attachment(&org_id, &id, &stored.file_id, &stored.original_filename)
            .await?,
    )
}

/// Gives the browser a short-lived link, so downloads never pass through this server.
async fn link_attachment(
    State(app): Shared,
    Extension(person): Person,
    TaskId(id): TaskId,
) -> Answer {
    let task = found(app.store.get(&person.organisation_id, &id).await?)?;
    let file_id = task.attachment_file_id.ok_or_else(Refusal::not_found)?;
    let grant = blocking(move || {
        let request = AppFileGrantRequest {
            disposition: "attachment".to_owned(),
            ttl_seconds: 300,
        };
        app.client
            .app()
            .files()
            .create_download_grant(&person.organisation_id, &file_id, &request)
    })
    .await?
    .map_err(|error| Refusal::failed(StatusCode::BAD_GATEWAY, "grant_failed", error))?;
    Ok(Json(json!({ "downloadUrl": grant.download_url })).into_response())
}

/// Emails a reminder. It is for administrators: the email goes to any address they type.
async fn send_reminder(
    State(app): Shared,
    Administrator(person): Administrator,
    TaskId(id): TaskId,
    JsonObject(body): JsonObject,
) -> Answer {
    let task = found(app.store.get(&person.organisation_id, &id).await?)?;
    let recipient = body
        .get("recipientEmail")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_owned();
    if recipient.is_empty() {
        return Err(Refusal::bad_request("recipient_email_required"));
    }
    // Leaves room for "Reminder: " in the 255 bytes Custd allows for a title, and never splits a character.
    let title = task.title[..task.title.floor_char_boundary(245)].to_owned();
    let sent = blocking(move || {
        send_email(
            &app.client,
            format!("task-reminder:{id}:{}", Uuid::new_v4()),
            "task.reminder",
            &recipient,
            format!("Reminder: {title}"),
            format!("The task \"{title}\" is waiting for you."),
        )
    })
    .await?
    .map_err(|error| Refusal::failed(StatusCode::BAD_GATEWAY, "notify_failed", error))?;
    let reply = json!({ "status": sent.status, "notificationId": sent.notification_id });
    Ok((StatusCode::ACCEPTED, Json(reply)).into_response())
}

async fn custd_screens(
    Extension(gateway): Extension<AppUserGateway>,
    method: Method,
    uri: Uri,
    headers: HeaderMap,
    RawBody(body): RawBody,
) -> Answer {
    let reply = blocking(move || {
        gateway.handle(&AppUserGatewayRequest {
            method: method.as_str(),
            path: uri.path().trim_start_matches("/custd"),
            query: uri.query().unwrap_or_default(),
            body: &body,
            bearer_token: bearer_token(&headers),
        })
    })
    .await?;
    let status = StatusCode::from_u16(reply.status).unwrap_or(StatusCode::BAD_GATEWAY);
    let headers = [
        ("content-type", "application/json"),
        ("cache-control", "no-store"),
    ];
    Ok((status, headers, reply.body).into_response())
}

fn found(task: Option<Task>) -> Result<Task, Refusal> {
    task.ok_or_else(Refusal::not_found)
}

fn task_reply(task: Option<Task>) -> Answer {
    Ok(Json(json!({ "task": found(task)? })).into_response())
}

/// Reads `{"title", "completed"}`; both may be left out.
fn read_patch(body: &Map<String, Value>) -> Result<TaskPatch, Refusal> {
    let mut patch = TaskPatch::default();
    if let Some(title) = body.get("title") {
        let title = title.as_str().filter(|title| !title.contains('\0'));
        let title = title
            .ok_or_else(|| Refusal::bad_request("invalid_title"))?
            .trim();
        if title.is_empty() {
            return Err(Refusal::bad_request("title_required"));
        }
        patch.title = Some(title.to_owned());
    }
    if let Some(completed) = body.get("completed") {
        let completed = completed
            .as_bool()
            .ok_or_else(|| Refusal::bad_request("invalid_completed"))?;
        patch.completed = Some(completed);
    }
    Ok(patch)
}

/// These use a fake Custd and the memory store, so they need no network and no database.
#[cfg(test)]
mod tests {
    use axum::body::{Body, to_bytes};
    use custd_sdk::testing::{FakeCustd, FakeTokenOptions};
    use tower::ServiceExt;

    use super::*;

    fn sign_in(fake: &FakeCustd, organisation: &str) -> String {
        fake.mint_token(&FakeTokenOptions {
            subject: "user-1".to_owned(),
            organisation_id: organisation.to_owned(),
            role: "member".to_owned(),
            roles: vec!["member".to_owned()],
            ..FakeTokenOptions::default()
        })
    }

    async fn request(
        app: &Router,
        token: &str,
        method: &str,
        path: &str,
        body: &str,
    ) -> (u16, Value) {
        let request = Request::builder()
            .method(method)
            .uri(path)
            .header("authorization", format!("Bearer {token}"))
            .body(Body::from(body.to_owned()))
            .unwrap();
        let response = app.clone().oneshot(request).await.unwrap();
        let status = response.status().as_u16();
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        (status, serde_json::from_slice(&body).unwrap())
    }

    #[tokio::test]
    async fn keeps_tasks_inside_one_organisation() {
        let fake = FakeCustd::new();
        let app = router(fake.client(), Store::memory()).unwrap();
        let alpha = sign_in(&fake, "org-alpha");
        let (status, _) =
            request(&app, &alpha, "POST", "/api/tasks", r#"{"title":"Ship it"}"#).await;
        assert_eq!(status, 201);
        let (_, own) = request(&app, &alpha, "GET", "/api/tasks", "").await;
        assert_eq!(own["tasks"][0]["title"], "Ship it");
        let (_, other) = request(&app, &sign_in(&fake, "org-beta"), "GET", "/api/tasks", "").await;
        assert_eq!(other, json!({ "tasks": [] }));
    }

    #[tokio::test]
    async fn refuses() {
        let fake = FakeCustd::new();
        let app = router(fake.client(), Store::memory()).unwrap();
        let member = sign_in(&fake, "org-alpha");
        for (name, token, method, path, body, expected) in [
            ("no sign-in", "", "GET", "/api/tasks", "", 401),
            (
                "unknown path",
                member.as_str(),
                "GET",
                "/api/unknown",
                "",
                404,
            ),
            (
                "blank title",
                &member,
                "POST",
                "/api/tasks",
                r#"{"title":" "}"#,
                400,
            ),
            ("not an object", &member, "POST", "/api/tasks", "[]", 400),
            (
                "member deletes",
                &member,
                "DELETE",
                "/api/tasks/task-1",
                "",
                403,
            ),
        ] {
            assert_eq!(
                request(&app, token, method, path, body).await.0,
                expected,
                "{name}"
            );
        }
    }
}
