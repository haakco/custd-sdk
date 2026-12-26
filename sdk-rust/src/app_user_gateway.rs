//! Gives signed-in app users the Custd screens of their own organisation, through your app's own
//! server.

use std::collections::BTreeMap;
use std::error::Error as StdError;
use std::fmt;
use std::sync::Arc;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{
    AppClient, ApplicationPrincipal, ApplicationTokenError, ApplicationTokenVerifier,
    CommitCSVImportRequest, CreateCSVImportRequest, Error, FieldRule, ImportDetail,
    MarkAllReadRequest, OrgInvitation, OrgInvitationCreateRequest, OrgMemberRolesUpdateRequest,
    PatchCSVRowsRequest, PrincipalOrganisationsResponse, Result, RowPatch, UpdateCSVMappingRequest,
    UpdatePreferencesRequest,
};

/// Where the Custd React components expect the gateway.
pub const APP_USER_GATEWAY_PREFIX: &str = "/api/custd";
/// The largest body the gateway reads. Bound your server's body reader to it.
pub const APP_USER_GATEWAY_MAX_BODY_BYTES: usize = 10 << 20;

const MAX_BODY_BYTES: usize = 1 << 20;
const IMPORT_PREVIEW_ROWS: i64 = 100;
const IMPORT_BATCH_ROWS: usize = 500;
const ADMINISTRATOR_ROLE: &str = "administrator";
const DEFAULT_IMPORT_ROLES: [&str; 2] = [ADMINISTRATOR_ROLE, "member"];

/// One column people can import, checked by Custd.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct AppUserImportField {
    #[serde(flatten)]
    pub rule: FieldRule,
    /// What the import screen shows.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
}

/// One valid row of a committed import. `values` is keyed by field name.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUserImportedRow {
    pub row_number: i64,
    pub values: BTreeMap<String, Value>,
}

/// The result of storing or removing an import's rows in your app.
pub type AppUserImportResult = std::result::Result<(), Box<dyn StdError + Send + Sync>>;
/// Stores rows of a committed import: principal, import ID, rows.
pub type AppUserImportCommitted = Arc<
    dyn Fn(&ApplicationPrincipal, &str, &[AppUserImportedRow]) -> AppUserImportResult + Send + Sync,
>;
/// Removes the rows of an undone import: principal, import ID.
pub type AppUserImportUndone =
    Arc<dyn Fn(&ApplicationPrincipal, &str) -> AppUserImportResult + Send + Sync>;

/// Configures CSV imports.
#[derive(Clone, Default)]
pub struct AppUserGatewayImports {
    /// The columns your app accepts. The browser cannot change them.
    pub fields: Vec<AppUserImportField>,
    /// Roles that may import. Default administrator and member, unless `permissions` is set.
    pub roles: Option<Vec<String>>,
    /// Permissions that may import; any one is enough.
    pub permissions: Vec<String>,
    /// Stores the valid rows of a committed import in your app, at most 500 at a time. A retry
    /// repeats rows, so key what you store by import ID and row number.
    pub on_committed: Option<AppUserImportCommitted>,
    /// Removes what `on_committed` stored. It may be repeated.
    pub on_undone: Option<AppUserImportUndone>,
}

impl fmt::Debug for AppUserGatewayImports {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppUserGatewayImports")
            .field("fields", &self.fields)
            .field("roles", &self.roles)
            .field("permissions", &self.permissions)
            .finish_non_exhaustive()
    }
}

/// One app-user request.
#[derive(Clone, Copy, Default)]
pub struct AppUserGatewayRequest<'a> {
    pub method: &'a str,
    /// The path after the prefix, still percent-encoded, for example `/team/members`.
    pub path: &'a str,
    /// The query string, without `?`.
    pub query: &'a str,
    pub body: &'a [u8],
    /// The app user's access token, without `Bearer`.
    pub bearer_token: &'a str,
}

impl fmt::Debug for AppUserGatewayRequest<'_> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppUserGatewayRequest")
            .field("method", &self.method)
            .field("path", &self.path)
            .finish_non_exhaustive()
    }
}

/// The answer to send, with `Content-Type: application/json` and `Cache-Control: no-store`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppUserGatewayResponse {
    pub status: u16,
    /// JSON, or empty with status 204.
    pub body: Vec<u8>,
}

impl AppUserGatewayResponse {
    /// The headers of every answer.
    pub const HEADERS: [(&'static str, &'static str); 2] = [
        ("Content-Type", "application/json"),
        ("Cache-Control", "no-store"),
    ];
}

/// Organisations, team, inbox, notification preferences, plan and CSV imports for one app user.
///
/// Mount it in your app server under [`APP_USER_GATEWAY_PREFIX`]. The person, environment and
/// organisation always come from the verified token, never from the request, and only its fixed
/// routes exist. Calls are blocking.
#[derive(Clone)]
pub struct AppUserGateway {
    app: AppClient,
    verifier: ApplicationTokenVerifier,
    imports: AppUserGatewayImports,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Route {
    Organisations,
    Roster,
    Invite,
    RevokeInvitation,
    UpdateRoles,
    RemoveMember,
    Inbox,
    MarkRead,
    MarkAllRead,
    Preferences,
    UpdatePreferences,
    Plan,
    Plans,
    CreateImport,
    GetImport,
    MapImport,
    PatchImport,
    CommitImport,
    UndoImport,
}

struct Call<'a> {
    principal: &'a ApplicationPrincipal,
    id: &'a str,
    query: BTreeMap<String, String>,
    body: Value,
}

struct Refusal {
    status: u16,
    code: String,
}

type Answer = std::result::Result<Option<Value>, Refusal>;

impl AppUserGateway {
    /// Builds the gateway from the server's own app client and its environment's token verifier.
    pub fn new(app: AppClient, imports: AppUserGatewayImports) -> Result<Self> {
        let verifier = app.verifier()?;
        Ok(Self::with_verifier(app, verifier, imports))
    }

    /// Builds the gateway with your own token verifier.
    pub fn with_verifier(
        app: AppClient,
        verifier: ApplicationTokenVerifier,
        imports: AppUserGatewayImports,
    ) -> Self {
        Self {
            app,
            verifier,
            imports,
        }
    }

    /// Answers one request. A refusal or failure is a response with `error` and `message`.
    pub fn handle(&self, request: &AppUserGatewayRequest<'_>) -> AppUserGatewayResponse {
        match self.answer(request) {
            Ok((_, None)) => AppUserGatewayResponse {
                status: 204,
                body: Vec::new(),
            },
            Ok((status, Some(value))) => json_response(status, &value),
            Err(refusal) => {
                let body = serde_json::json!({
                    "error": refusal.code,
                    "message": message(&refusal.code),
                });
                json_response(refusal.status, &body)
            }
        }
    }

    fn answer(
        &self,
        request: &AppUserGatewayRequest<'_>,
    ) -> std::result::Result<(u16, Option<Value>), Refusal> {
        let (route, id) = match_route(request.method, request.path)
            .ok_or_else(|| Refusal::new(404, "not_found"))?;
        let principal = self.authenticate(request.bearer_token)?;
        if route.is_import() && !self.may_import(&principal) {
            return Err(Refusal::new(403, "import_not_allowed"));
        }
        if request.body.len() > route.max_body_bytes() {
            return Err(Refusal::new(413, "body_too_large"));
        }
        let call = Call {
            principal: &principal,
            id,
            query: url::form_urlencoded::parse(request.query.as_bytes())
                .into_owned()
                .collect(),
            body: parse_body(request.body)?,
        };
        let result = if route.is_import() {
            self.run_import(route, &call)?
        } else {
            self.run(route, &call)?
        };
        Ok((route.status(), result))
    }

    fn authenticate(&self, token: &str) -> std::result::Result<ApplicationPrincipal, Refusal> {
        self.verifier.verify(token).map_err(|error| match error {
            ApplicationTokenError::Refused(_) => Refusal::new(401, "unauthorized"),
            _ => Refusal::new(503, "sign_in_unavailable"),
        })
    }

    fn may_import(&self, principal: &ApplicationPrincipal) -> bool {
        let permissions = &self.imports.permissions;
        let by_role = match &self.imports.roles {
            Some(roles) => roles.iter().any(|role| holds_role(principal, role)),
            None => {
                permissions.is_empty()
                    && DEFAULT_IMPORT_ROLES
                        .iter()
                        .any(|role| holds_role(principal, role))
            }
        };
        by_role
            || permissions
                .iter()
                .any(|permission| principal.has_permission(permission))
    }

    fn run(&self, route: Route, call: &Call<'_>) -> Answer {
        let organisation = call.principal.organisation_id.as_str();
        let subject = call.principal.subject.as_str();
        let (teams, inbox) = (self.app.teams(), self.app.inbox());
        match route {
            Route::Organisations => self.organisations(call),
            Route::Roster => to_json(&teams.list_members(organisation)?),
            Route::Invite => self.invite(call),
            Route::RevokeInvitation => {
                if !holds_role(call.principal, ADMINISTRATOR_ROLE) {
                    return Err(Refusal::new(403, "privilege_escalation_refused"));
                }
                teams.revoke_invitation(organisation, call.id)?;
                Ok(None)
            }
            Route::UpdateRoles => self.update_roles(call),
            Route::RemoveMember => {
                teams.remove_member(organisation, call.id, Some(subject))?;
                Ok(None)
            }
            Route::Inbox => to_json(&inbox.list(
                subject,
                Some(organisation),
                call.flag("unreadOnly")?,
                call.number("limit")?,
            )?),
            Route::MarkRead => to_json(&inbox.mark_read(subject, call.id)?),
            Route::MarkAllRead => {
                let request = MarkAllReadRequest::default();
                to_json(&inbox.mark_all_read(subject, &request, Some(organisation))?)
            }
            Route::Preferences => to_json(&inbox.get_preferences(subject)?),
            Route::UpdatePreferences => {
                let request: UpdatePreferencesRequest = call.body()?;
                to_json(&inbox.update_preferences(subject, &request)?)
            }
            Route::Plan => to_json(&self.app.entitlements().get_org_plan(organisation)?),
            _ => to_json(&self.app.entitlements().list_plans()?),
        }
    }

    fn organisations(&self, call: &Call<'_>) -> Answer {
        #[derive(Serialize)]
        #[serde(rename_all = "camelCase")]
        struct Organisations<'a> {
            #[serde(flatten)]
            organisations: PrincipalOrganisationsResponse,
            current_organisation_id: &'a str,
        }
        to_json(&Organisations {
            organisations: self
                .app
                .teams()
                .list_principal_organisations(&call.principal.subject)?,
            current_organisation_id: &call.principal.organisation_id,
        })
    }

    fn invite(&self, call: &Call<'_>) -> Answer {
        #[derive(Deserialize)]
        struct Input {
            email: String,
            role: Option<String>,
            roles: Option<Vec<String>>,
        }
        // Custd emails the invitation. Its token would let the inviter accept as the invited
        // person, so it is left out.
        #[derive(Serialize)]
        #[serde(rename_all = "camelCase")]
        struct Invited {
            invitation: OrgInvitation,
            expires_at: String,
        }
        let input: Input = call.body()?;
        let created = self.app.teams().create_invitation(
            &call.principal.organisation_id,
            &OrgInvitationCreateRequest {
                email: input.email,
                role: input.role,
                roles: input.roles.unwrap_or_default(),
                actor_subject: Some(call.principal.subject.clone()),
                ..OrgInvitationCreateRequest::default()
            },
        )?;
        to_json(&Invited {
            invitation: created.invitation,
            expires_at: created.expires_at,
        })
    }

    fn update_roles(&self, call: &Call<'_>) -> Answer {
        #[derive(Deserialize)]
        struct Input {
            role: Option<String>,
            roles: Option<Vec<String>>,
        }
        let input: Input = call.body()?;
        to_json(&self.app.teams().update_member_roles(
            &call.principal.organisation_id,
            call.id,
            &OrgMemberRolesUpdateRequest {
                role: input.role,
                roles: input.roles.unwrap_or_default(),
                actor_subject: Some(call.principal.subject.clone()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        )?)
    }

    fn run_import(&self, route: Route, call: &Call<'_>) -> Answer {
        match route {
            Route::CreateImport => self.create_import(call),
            Route::MapImport => self.map_import(call),
            Route::PatchImport => self.patch_import(call),
            Route::CommitImport => self.commit_import(call),
            Route::UndoImport => self.undo_import(call),
            _ => {
                let limit = call.number("limit")?.unwrap_or(IMPORT_PREVIEW_ROWS);
                let offset = call.number("offset")?;
                self.read_import(call, limit, offset, call.flag("onlyErrors")?)
            }
        }
    }

    fn import_schema(&self) -> Vec<FieldRule> {
        self.imports
            .fields
            .iter()
            .map(|field| field.rule.clone())
            .collect()
    }

    fn create_import(&self, call: &Call<'_>) -> Answer {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Input {
            filename: String,
            csv_content: String,
            mapping: Option<BTreeMap<String, String>>,
        }
        let input: Input = call.body()?;
        self.import_view(self.app.imports().create(
            &call.principal.organisation_id,
            &CreateCSVImportRequest {
                filename: input.filename,
                csv_content: input.csv_content,
                mapping: input.mapping.unwrap_or_default(),
                preview_limit: Some(IMPORT_PREVIEW_ROWS),
                schema: self.import_schema(),
            },
        )?)
    }

    fn map_import(&self, call: &Call<'_>) -> Answer {
        #[derive(Deserialize)]
        struct Input {
            mapping: BTreeMap<String, String>,
        }
        let input: Input = call.body()?;
        self.app.imports().update_mapping(
            &call.principal.organisation_id,
            call.id,
            &UpdateCSVMappingRequest {
                mapping: input.mapping,
                schema: self.import_schema(),
            },
        )?;
        self.read_import(call, IMPORT_PREVIEW_ROWS, None, None)
    }

    fn patch_import(&self, call: &Call<'_>) -> Answer {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Row {
            row_number: i64,
            values: BTreeMap<String, String>,
        }
        #[derive(Deserialize)]
        struct Input {
            rows: Vec<Row>,
        }
        let input: Input = call.body()?;
        let rows = input
            .rows
            .into_iter()
            .map(|row| RowPatch {
                row_number: row.row_number,
                values: row.values,
            })
            .collect();
        self.app.imports().patch_rows(
            &call.principal.organisation_id,
            call.id,
            &PatchCSVRowsRequest { rows },
        )?;
        self.read_import(call, IMPORT_PREVIEW_ROWS, None, None)
    }

    fn read_import(
        &self,
        call: &Call<'_>,
        limit: i64,
        offset: Option<i64>,
        only_errors: Option<bool>,
    ) -> Answer {
        self.import_view(self.app.imports().get(
            &call.principal.organisation_id,
            call.id,
            Some(limit),
            offset,
            only_errors,
        )?)
    }

    /// The import with the app's labels on its schema.
    fn import_view(&self, mut detail: ImportDetail) -> Answer {
        let schema: Vec<AppUserImportField> = std::mem::take(&mut detail.schema)
            .into_iter()
            .map(|rule| AppUserImportField {
                label: self
                    .imports
                    .fields
                    .iter()
                    .find(|field| field.rule.name == rule.name)
                    .and_then(|field| field.label.clone()),
                rule,
            })
            .collect();
        let mut view = to_json(&detail)?;
        if let Some(Value::Object(fields)) = &mut view {
            fields.insert("schema".to_owned(), serde_json::json!(schema));
        }
        Ok(view)
    }

    fn commit_import(&self, call: &Call<'_>) -> Answer {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Input {
            skip_invalid: Option<bool>,
        }
        let input: Input = call.body()?;
        let committed = self.app.imports().commit(
            &call.principal.organisation_id,
            call.id,
            &CommitCSVImportRequest {
                skip_invalid: Some(input.skip_invalid.unwrap_or(false)),
            },
        );
        let result = match committed {
            Ok(result) => to_json(&result)?,
            Err(error) => {
                let detail = self.finished_import(call, error, "committed")?;
                Some(serde_json::json!({
                    "importId": call.id,
                    "status": detail.status,
                    "committedRows": detail.valid_rows,
                    "skippedRows": detail.error_rows,
                    "committedAt": detail.committed_at,
                }))
            }
        };
        self.hand_over_rows(call)?;
        Ok(result)
    }

    fn undo_import(&self, call: &Call<'_>) -> Answer {
        let organisation = &call.principal.organisation_id;
        let result = match self.app.imports().undo(organisation, call.id) {
            Ok(result) => to_json(&result)?,
            Err(error) => {
                let detail = self.finished_import(call, error, "undone")?;
                Some(serde_json::json!({
                    "importId": call.id,
                    "status": detail.status,
                    "undoneRows": detail.valid_rows,
                    "undoneAt": detail.undone_at,
                }))
            }
        };
        if let Some(on_undone) = &self.imports.on_undone {
            on_undone(call.principal, call.id).map_err(handler_failed)?;
        }
        Ok(result)
    }

    /// The import when Custd already moved it to `status`, so a failed handover can be retried.
    fn finished_import(
        &self,
        call: &Call<'_>,
        error: Error,
        status: &str,
    ) -> std::result::Result<ImportDetail, Refusal> {
        if !matches!(&error, Error::Api(api) if api.code() == Some("invalid_import_state")) {
            return Err(error.into());
        }
        let detail = self.app.imports().get(
            &call.principal.organisation_id,
            call.id,
            Some(1),
            None,
            None,
        )?;
        if detail.status == status {
            Ok(detail)
        } else {
            Err(error.into())
        }
    }

    fn hand_over_rows(&self, call: &Call<'_>) -> std::result::Result<(), Refusal> {
        let Some(on_committed) = &self.imports.on_committed else {
            return Ok(());
        };
        let mut offset = 0;
        loop {
            let page = self.app.imports().get(
                &call.principal.organisation_id,
                call.id,
                Some(IMPORT_BATCH_ROWS as i64),
                (offset > 0).then_some(offset),
                None,
            )?;
            let last = page.rows.len() < IMPORT_BATCH_ROWS;
            let rows: Vec<AppUserImportedRow> = page
                .rows
                .into_iter()
                .filter(|row| row.valid)
                .map(|row| AppUserImportedRow {
                    row_number: row.row_number,
                    values: row.mapped,
                })
                .collect();
            if !rows.is_empty() {
                on_committed(call.principal, call.id, &rows).map_err(handler_failed)?;
            }
            if last {
                return Ok(());
            }
            offset += IMPORT_BATCH_ROWS as i64;
        }
    }
}

impl Route {
    fn is_import(self) -> bool {
        matches!(
            self,
            Route::CreateImport
                | Route::GetImport
                | Route::MapImport
                | Route::PatchImport
                | Route::CommitImport
                | Route::UndoImport
        )
    }

    fn status(self) -> u16 {
        match self {
            Route::Invite | Route::CreateImport => 201,
            _ => 200,
        }
    }

    fn max_body_bytes(self) -> usize {
        match self {
            Route::CreateImport => APP_USER_GATEWAY_MAX_BODY_BYTES,
            _ => MAX_BODY_BYTES,
        }
    }
}

fn match_route<'a>(method: &str, path: &'a str) -> Option<(Route, &'a str)> {
    let segments: Vec<&'a str> = path.strip_prefix('/')?.split('/').collect();
    let (route, id) = match (method, segments.as_slice()) {
        ("GET", ["organisations"]) => (Route::Organisations, None),
        ("GET", ["team", "members"]) => (Route::Roster, None),
        ("POST", ["team", "invitations"]) => (Route::Invite, None),
        ("DELETE", ["team", "invitations", id]) => (Route::RevokeInvitation, Some(*id)),
        ("PUT", ["team", "members", id, "roles"]) => (Route::UpdateRoles, Some(*id)),
        ("DELETE", ["team", "members", id]) => (Route::RemoveMember, Some(*id)),
        ("GET", ["notifications", "inbox"]) => (Route::Inbox, None),
        ("POST", ["notifications", "inbox", id, "read"]) => (Route::MarkRead, Some(*id)),
        ("POST", ["notifications", "inbox", "read-all"]) => (Route::MarkAllRead, None),
        ("GET", ["notifications", "preferences"]) => (Route::Preferences, None),
        ("PUT", ["notifications", "preferences"]) => (Route::UpdatePreferences, None),
        ("GET", ["billing", "plan"]) => (Route::Plan, None),
        ("GET", ["billing", "plans"]) => (Route::Plans, None),
        ("POST", ["csv-imports"]) => (Route::CreateImport, None),
        ("GET", ["csv-imports", id]) => (Route::GetImport, Some(*id)),
        ("PUT", ["csv-imports", id, "mapping"]) => (Route::MapImport, Some(*id)),
        ("PATCH", ["csv-imports", id, "rows"]) => (Route::PatchImport, Some(*id)),
        ("POST", ["csv-imports", id, "commit"]) => (Route::CommitImport, Some(*id)),
        ("POST", ["csv-imports", id, "undo"]) => (Route::UndoImport, Some(*id)),
        _ => return None,
    };
    match id {
        Some(id) => is_identifier(id).then_some((route, id)),
        None => Some((route, "")),
    }
}

fn is_identifier(value: &str) -> bool {
    (1..=128).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
}

impl Call<'_> {
    /// The named fields of the body. Fields a route does not name never reach Custd.
    fn body<T: DeserializeOwned>(&self) -> std::result::Result<T, Refusal> {
        serde_json::from_value(self.body.clone()).map_err(|_| Refusal::invalid())
    }

    fn text(&self, name: &str) -> &str {
        self.query.get(name).map_or("", String::as_str)
    }

    fn number(&self, name: &str) -> std::result::Result<Option<i64>, Refusal> {
        let text = self.text(name);
        if text.is_empty() {
            return Ok(None);
        }
        if text.len() > 9 || !text.bytes().all(|byte| byte.is_ascii_digit()) {
            return Err(Refusal::invalid());
        }
        text.parse().map(Some).map_err(|_| Refusal::invalid())
    }

    fn flag(&self, name: &str) -> std::result::Result<Option<bool>, Refusal> {
        match self.text(name) {
            "" => Ok(None),
            "true" => Ok(Some(true)),
            "false" => Ok(Some(false)),
            _ => Err(Refusal::invalid()),
        }
    }
}

impl Refusal {
    fn new(status: u16, code: &str) -> Self {
        Self {
            status,
            code: code.to_owned(),
        }
    }

    fn invalid() -> Self {
        Self::new(400, "invalid_request")
    }
}

impl From<Error> for Refusal {
    fn from(error: Error) -> Self {
        let Error::Api(api) = error else {
            return Self::new(502, "custd_unavailable");
        };
        let code = api.code().unwrap_or_default();
        let fallback = match api.status {
            400 | 422 => "invalid_request",
            404 => "not_found",
            409 => "conflict",
            429 => return Self::new(429, "rate_limited"),
            403 if code == "privilege_escalation_refused" => return Self::new(403, code),
            // Any other refusal is about the server's credential, not about the person.
            _ => return Self::new(502, "custd_unavailable"),
        };
        let known = !message(code).is_empty();
        Self::new(api.status, if known { code } else { fallback })
    }
}

fn handler_failed(_: Box<dyn StdError + Send + Sync>) -> Refusal {
    Refusal::new(500, "import_handler_failed")
}

fn holds_role(principal: &ApplicationPrincipal, role: &str) -> bool {
    principal.role == role || principal.roles.iter().any(|held| held == role)
}

fn parse_body(body: &[u8]) -> std::result::Result<Value, Refusal> {
    if body.is_empty() {
        return Ok(Value::Object(serde_json::Map::new()));
    }
    match serde_json::from_slice(body) {
        Ok(value @ Value::Object(_)) => Ok(value),
        _ => Err(Refusal::invalid()),
    }
}

fn to_json<T: Serialize>(value: &T) -> Answer {
    serde_json::to_value(value)
        .map(Some)
        .map_err(|_| Refusal::new(502, "custd_unavailable"))
}

fn json_response(status: u16, value: &Value) -> AppUserGatewayResponse {
    AppUserGatewayResponse {
        status,
        body: value.to_string().into_bytes(),
    }
}

/// What a person reads for `code`, or "" for a code the gateway does not pass on.
fn message(code: &str) -> &'static str {
    match code {
        "unauthorized" => "Sign in again to continue.",
        "sign_in_unavailable" => "Sign-in could not be checked. Try again shortly.",
        "not_found" => "Not found.",
        "body_too_large" => "The request is too large.",
        "invalid_request" => "The request is not valid.",
        "import_not_allowed" => "Your role does not allow importing data.",
        "import_handler_failed" => {
            "The import was saved but the app could not finish it. Try again."
        }
        "conflict" => "This was changed by someone else. Reload and try again.",
        "rate_limited" => "Too many requests. Try again shortly.",
        "custd_unavailable" => "This is unavailable right now. Try again shortly.",
        "organisation_not_found" => "This organisation no longer exists.",
        "membership_not_found" => "This person is no longer a member.",
        "invitation_not_found" => "This invitation no longer exists.",
        "invitation_conflict" => "This person is already a member or already invited.",
        "role_unknown" => "This role does not exist.",
        "privilege_escalation_refused" => "Your role does not allow this change.",
        "last_administrator_protected" => "The last administrator cannot be changed or removed.",
        "import_not_found" => "This import no longer exists.",
        "import_row_not_found" => "This row no longer exists in the import.",
        "import_has_errors" => "Fix or skip the rows with errors before importing.",
        "invalid_import_state" => "This import can no longer be changed.",
        "invalid_csv_import" => "This CSV file or its column mapping is not valid.",
        _ => "",
    }
}

#[cfg(test)]
mod tests;
