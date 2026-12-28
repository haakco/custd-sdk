//! In-memory Steps 2–6 route handlers for [`crate::testing::FakeCustd`].

use std::collections::{BTreeMap, HashMap};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use jiff::Timestamp;
use jiff::tz::TimeZone;
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use crate::testing::FakeRecordedAuditEvent;
use crate::transport::{HttpRequest, HttpResponse, Method, TransportError};
use crate::{
    AppPlan, CommitResult, CreateCSVImportRequest, CreateKeyRequest, CreateWebhookRequest,
    CreateWebhookResponse, CreatedKeyResponse, CustomerWebhook,
    DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE, DURABLE_JOB_NOT_CANCELLABLE_CODE,
    DURABLE_JOB_NOT_RETRYABLE_CODE, Document, DurableJob, EmitWebhookRequest, EmitWebhookResponse,
    EnqueueJobRequest, EntitlementCheckRequest, EntitlementCheckResponse, EvaluatedFeatureFlag,
    FeatureFlag, Hit, ImportDetail, ImportSummary, InAppNotification, InboxResponse,
    IndexSearchDocumentsRequest, IndexSearchDocumentsResponse, KeyListResponse, KeySummary,
    ListDeliveriesResponse, ListJobsResponse, ListPDFTemplatesResponse, ListWebhooksResponse,
    MarkAllReadResult, MarkReadResult, NotificationPreferences, NotifyAttempt, NotifyRequest,
    NotifyResult, OrgAuditEvent, OrgAuditListResponse, OrgFeatureFlagsResponse, OrgInvitation,
    OrgInvitationCreateRequest, OrgInvitationCreated, OrgMember, OrgMemberListResponse,
    OrgMemberRolesResponse, OrgMemberRolesUpdateRequest, OrgPlanView, OrgSubscription,
    PatchCSVRowsRequest, PrincipalOrganisation, PrincipalOrganisationsResponse,
    ProcessingCsvExportRequest, PublishPDFTemplateRequest, QueryResult, RenderPDFRequest,
    RenderPDFResponse, RotateSigningSecretRequest, RowRecord,
    SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE, SearchQueryRequest, SigningSecretResponse,
    TemplateRecord, UndoResult, UpdateCSVMappingRequest, UpdatePreferencesRequest,
    UpdateWebhookRequest, UpdateWebhookResponse, UpsertFeatureFlagRequest, UpsertOrgPlanRequest,
    UpsertPlanRequest, VerifyKeyRequest, VerifyKeyResponse, WebhookDelivery,
};

struct FakeApiKeyEntry {
    summary: KeySummary,
    revoked: bool,
}

struct FakeWebhookEntry {
    webhook: CustomerWebhook,
    signing_secret: String,
}

#[derive(Default)]
pub(crate) struct FakeSteps2To6State {
    seq: u64,
    members_by_org: HashMap<String, HashMap<String, OrgMember>>,
    invites_by_org: HashMap<String, HashMap<String, OrgInvitation>>,
    api_keys_by_org: HashMap<String, HashMap<String, FakeApiKeyEntry>>,
    api_key_by_raw: HashMap<String, (String, String)>,
    plans: HashMap<String, AppPlan>,
    org_plans: HashMap<String, OrgSubscription>,
    flags: HashMap<String, FeatureFlag>,
    inbox_by_sub: HashMap<String, Vec<InAppNotification>>,
    prefs_by_sub: HashMap<String, NotificationPreferences>,
    webhooks_by_org: HashMap<String, HashMap<String, FakeWebhookEntry>>,
    deliveries_by_id: HashMap<String, WebhookDelivery>,
    jobs: HashMap<String, DurableJob>,
    search_docs_by_org: HashMap<String, HashMap<String, Document>>,
    imports_by_org: HashMap<String, HashMap<String, ImportDetail>>,
    pdf_templates: Vec<TemplateRecord>,
    /// Set once rotated.
    job_signing_secret: Option<String>,
    /// The replaced secret and when it stops signing.
    previous_job_signing_secret: Option<(String, SystemTime)>,
    pub(crate) clock: FakeClock,
}

/// Where a fake gets the time it writes: the system clock unless a test gives another.
#[derive(Clone)]
pub(crate) struct FakeClock(pub(crate) Arc<dyn Fn() -> SystemTime + Send + Sync>);

impl Default for FakeClock {
    fn default() -> Self {
        Self(Arc::new(SystemTime::now))
    }
}

impl FakeClock {
    pub(crate) fn now(&self) -> SystemTime {
        (self.0)()
    }

    pub(crate) fn iso(&self) -> String {
        self.iso_in(Duration::ZERO)
    }

    pub(crate) fn iso_in(&self, ahead: Duration) -> String {
        crate::rfc3339::format_rfc3339_utc(self.now() + ahead)
    }
}

const DAY: Duration = Duration::from_secs(86_400);

impl FakeSteps2To6State {
    pub(crate) fn set_job_status(&mut self, job_id: &str, status: &str) -> bool {
        let Some(job) = self.jobs.get_mut(job_id) else {
            return false;
        };
        job.status = status.to_owned();
        job.updated_at = self.clock.iso();
        true
    }

    fn next_id(&mut self, prefix: &str) -> String {
        self.seq += 1;
        format!("{prefix}-{:012}", self.seq)
    }

    fn enqueue_job(
        &mut self,
        env_id: &str,
        req: EnqueueJobRequest,
    ) -> std::result::Result<HttpResponse, TransportError> {
        if has_nul(req.idempotency_key.as_deref()) || payload_has_nul(&req.payload) {
            return invalid(
                "invalid durable job request: idempotencyKey and payload must not contain a NUL character",
            );
        }
        let mut job = DurableJob {
            environment_id: env_id.to_owned(),
            organisation_id: trimmed(req.organisation_id),
            job_key: req.job_key.trim().to_owned(),
            target_url: req.target_url.trim().to_owned(),
            idempotency_key: trimmed(req.idempotency_key),
            payload: req.payload,
            status: "queued".to_owned(),
            max_attempts: req.max_attempts.filter(|max| *max > 0).unwrap_or(5),
            run_after: req.run_after.unwrap_or_else(|| self.clock.iso()),
            created_at: self.clock.iso(),
            updated_at: self.clock.iso(),
            ..DurableJob::default()
        };
        let existing = self.jobs.values().find(|existing| {
            job.idempotency_key.is_some()
                && existing.environment_id == job.environment_id
                && existing.idempotency_key == job.idempotency_key
        });
        if let Some(existing) = existing {
            let same = existing.job_key == job.job_key
                && existing.target_url == job.target_url
                && existing.organisation_id == job.organisation_id
                && existing.payload == job.payload;
            return if same {
                json_resp(200, existing)
            } else {
                job_conflict(
                    DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE,
                    "durable job idempotency key conflict",
                )
            };
        }
        job.id = self.next_id("01950000-0000-7000-8a00");
        self.jobs.insert(job.id.clone(), job.clone());
        json_resp(201, &job)
    }

    fn job_secret(&self) -> SigningSecretResponse {
        let active = self
            .previous_job_signing_secret
            .as_ref()
            .filter(|(_, expires_at)| *expires_at > self.clock.now());
        SigningSecretResponse {
            signing_secret: self
                .job_signing_secret
                .clone()
                .unwrap_or_else(|| "jobsec_fake".to_owned()),
            previous_signing_secret: active.map(|(secret, _)| secret.clone()),
            previous_signing_secret_expires_at: active
                .map(|(_, expires_at)| crate::rfc3339::format_rfc3339_utc(*expires_at)),
        }
    }

    fn rotate_job_secret(
        &mut self,
        req: RotateSigningSecretRequest,
    ) -> std::result::Result<HttpResponse, TransportError> {
        let current = self.job_secret();
        let revoke = req.revoke_previous == Some(true);
        if current.previous_signing_secret.is_some() && !revoke && req.force != Some(true) {
            return job_conflict(
                SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE,
                "signing_secret_rotation_in_progress: previous secret grace window is active; \
                 pass force=true to overwrite or revokePrevious=true to revoke",
            );
        }
        self.previous_job_signing_secret = (!revoke).then(|| {
            let expires_at = self.clock.now() + DAY;
            (current.signing_secret, expires_at)
        });
        self.job_signing_secret = Some(format!("jobsec_{}", self.next_id("rotated")));
        json_resp(200, &self.job_secret())
    }

    pub(crate) fn add_org_member(&mut self, org_id: &str, mut member: OrgMember) {
        if member.joined_at.is_empty() {
            member.joined_at = self.clock.iso();
        }
        self.members_by_org
            .entry(org_id.to_owned())
            .or_default()
            .insert(member.membership_id.clone(), member);
    }

    pub(crate) fn dispatch(
        &mut self,
        method: Method,
        segments: &[&str],
        query: &HashMap<String, String>,
        request: &HttpRequest,
        audit_events: &[FakeRecordedAuditEvent],
    ) -> Option<std::result::Result<HttpResponse, TransportError>> {
        self.dispatch_admin(method, segments, query, request, audit_events)
            .or_else(|| self.dispatch_notifications(method, segments, query, request))
            .or_else(|| self.dispatch_processing(method, segments, query, request))
    }

    fn dispatch_admin(
        &mut self,
        method: Method,
        segments: &[&str],
        query: &HashMap<String, String>,
        request: &HttpRequest,
        audit_events: &[FakeRecordedAuditEvent],
    ) -> Option<std::result::Result<HttpResponse, TransportError>> {
        match (method, segments) {
            (
                Method::Post,
                [
                    "api",
                    "v1",
                    "admin",
                    "environments",
                    _,
                    "api-keys",
                    "verify",
                ],
            ) => {
                let req: VerifyKeyRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                if let Some((org_id, key_id)) = self.api_key_by_raw.get(&req.key)
                    && let Some(entry) =
                        self.api_keys_by_org.get(org_id).and_then(|m| m.get(key_id))
                {
                    if entry.revoked {
                        return Some(json_resp(
                            200,
                            &VerifyKeyResponse {
                                valid: false,
                                reason: "revoked".to_owned(),
                                ..VerifyKeyResponse::default()
                            },
                        ));
                    }
                    return Some(json_resp(
                        200,
                        &VerifyKeyResponse {
                            valid: true,
                            reason: "ok".to_owned(),
                            key_id: Some(entry.summary.id.clone()),
                            environment_id: Some(entry.summary.environment_id.clone()),
                            organisation_id: Some(entry.summary.organisation_id.clone()),
                            name: Some(entry.summary.name.clone()),
                            scopes: entry.summary.scopes.clone(),
                            expires_at: entry.summary.expires_at.clone(),
                        },
                    ));
                }
                Some(json_resp(
                    200,
                    &VerifyKeyResponse {
                        valid: false,
                        reason: "not_found".to_owned(),
                        ..VerifyKeyResponse::default()
                    },
                ))
            }
            (Method::Get, ["api", "v1", "admin", "environments", env_id, "plans"]) => {
                Some(json_resp(
                    200,
                    &json!({ "environmentId": env_id, "plans": self.plans.values().collect::<Vec<_>>() }),
                ))
            }
            (
                Method::Put,
                [
                    "api",
                    "v1",
                    "admin",
                    "environments",
                    env_id,
                    "plans",
                    plan_key,
                ],
            ) => {
                let req: UpsertPlanRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let plan = AppPlan {
                    id: self.next_id("01950000-0000-7000-8700"),
                    environment_id: (*env_id).to_owned(),
                    plan_key: (*plan_key).to_owned(),
                    name: req.name,
                    features: req.features,
                    limits: req.limits,
                    trial_days: req.trial_days.unwrap_or(0),
                    monthly_price_cents: req.monthly_price_cents.unwrap_or(0),
                    currency: req.currency.unwrap_or_else(|| "USD".to_owned()),
                    grace_period_days: req.grace_period_days.unwrap_or(7),
                    failed_payment_action: req
                        .failed_payment_action
                        .map(|a| a.as_str().to_owned())
                        .unwrap_or_else(|| "read_only".to_owned()),
                    created_at: self.clock.iso(),
                    updated_at: self.clock.iso(),
                };
                self.plans.insert((*plan_key).to_owned(), plan.clone());
                Some(json_resp(200, &plan))
            }
            (Method::Delete, ["api", "v1", "admin", "environments", _, "plans", plan_key]) => {
                if self.org_plans.values().any(|sub| sub.plan_key == *plan_key) {
                    return Some(problem(
                        409,
                        "plan_in_use",
                        "an organisation is on this plan",
                    ));
                }
                self.plans.remove(*plan_key);
                Some(no_content())
            }
            (
                Method::Get,
                [
                    "api",
                    "v1",
                    "admin",
                    "environments",
                    env_id,
                    "feature-flags",
                ],
            ) => Some(json_resp(
                200,
                &json!({ "environmentId": env_id, "flags": self.flags.values().collect::<Vec<_>>() }),
            )),
            (
                Method::Put,
                [
                    "api",
                    "v1",
                    "admin",
                    "environments",
                    env_id,
                    "feature-flags",
                    flag_key,
                ],
            ) => {
                let req: UpsertFeatureFlagRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let flag = FeatureFlag {
                    id: self.next_id("01950000-0000-7000-8800"),
                    environment_id: (*env_id).to_owned(),
                    flag_key: (*flag_key).to_owned(),
                    description: req.description.unwrap_or_default(),
                    default_enabled: req.default_enabled.unwrap_or(false),
                    org_overrides: req.org_overrides,
                    rollout_percent: req.rollout_percent.unwrap_or(0),
                    created_at: self.clock.iso(),
                    updated_at: self.clock.iso(),
                };
                self.flags.insert((*flag_key).to_owned(), flag.clone());
                Some(json_resp(200, &flag))
            }
            (
                Method::Delete,
                [
                    "api",
                    "v1",
                    "admin",
                    "environments",
                    _,
                    "feature-flags",
                    flag_key,
                ],
            ) => {
                self.flags.remove(*flag_key);
                Some(no_content())
            }
            (
                Method::Get,
                [
                    "api",
                    "v1",
                    "admin",
                    "environments",
                    env_id,
                    "principals",
                    subject,
                    "organisations",
                ],
            ) => {
                let mut orgs = Vec::new();
                for (oid, members) in &self.members_by_org {
                    for m in members.values() {
                        if m.subject == *subject {
                            orgs.push(PrincipalOrganisation {
                                organisation_id: oid.clone(),
                                slug: oid.clone(),
                                name: oid.clone(),
                                role: m.role.clone(),
                                roles: m.roles.clone(),
                                permissions: m.permissions.clone(),
                            });
                        }
                    }
                }
                Some(json_resp(
                    200,
                    &PrincipalOrganisationsResponse {
                        environment_id: (*env_id).to_owned(),
                        subject: (*subject).to_owned(),
                        organisations: orgs,
                    },
                ))
            }
            (
                _,
                [
                    "api",
                    "v1",
                    "admin",
                    "environments",
                    env_id,
                    "organisations",
                    org_id,
                    rest @ ..,
                ],
            ) => {
                self.dispatch_admin_org(method, env_id, org_id, rest, query, request, audit_events)
            }
            _ => None,
        }
    }

    /// Why Custd would refuse who is acting. A server must name the person acting on members,
    /// invitations and keys. Team writes enforce active membership, `team.manage` / administrator
    /// authorization and built-in role rank bounds; API key writes bound requested scopes against
    /// a seeded member's permissions without requiring `team.manage`.
    fn refused_actor(
        &self,
        org_id: &str,
        rest: &[&str],
        query: &HashMap<String, String>,
        request: &HttpRequest,
    ) -> Option<&'static str> {
        let area = rest.first().copied().unwrap_or_default();
        if request.method == Method::Get || !["members", "invitations", "api-keys"].contains(&area)
        {
            return None;
        }
        let body: Value = parse_json(request).unwrap_or_default();
        let subject = body["actorSubject"]
            .as_str()
            .or_else(|| query.get("actorSubject").map(String::as_str))
            .unwrap_or_default()
            .trim();
        if subject.is_empty() {
            return Some("actorSubject is required");
        }
        let actor = self
            .members_by_org
            .get(org_id)
            .and_then(|members| members.values().find(|m| m.subject == subject));
        if area == "api-keys" {
            let actor = actor?;
            let holds = |scope: &str| actor.permissions.iter().any(|p| p == "*" || p == scope);
            let exceeds = body["scopes"]
                .as_array()?
                .iter()
                .filter_map(Value::as_str)
                .any(|scope| !holds(scope));
            return exceeds.then_some("a key cannot do more than the person creating it");
        }
        self.refused_team_write(org_id, rest, request.method, &body, actor)
    }

    fn refused_team_write(
        &self,
        org_id: &str,
        rest: &[&str],
        method: Method,
        body: &Value,
        actor: Option<&OrgMember>,
    ) -> Option<&'static str> {
        let Some(actor) = actor else {
            return Some("actor is not an active member of this organisation");
        };
        if !can_manage_team(actor) {
            return Some("actor is not allowed to manage the team");
        }
        if is_administrator(actor) {
            return None;
        }
        let actor_rank = highest_built_in_role_rank(&actor.role, &actor.roles);
        let exceeds_roles = |roles: &[String]| {
            roles
                .iter()
                .map(|r| built_in_role_rank(r))
                .any(|rank| rank > 0 && rank > actor_rank)
        };
        match (method, rest) {
            (Method::Post, ["invitations"]) => {
                let requested = requested_roles_from_body(body);
                exceeds_roles(&requested)
                    .then_some("cannot grant a role higher than the actor holds")
            }
            (Method::Delete, ["invitations", inv_id]) => {
                let target_rank = self
                    .invites_by_org
                    .get(org_id)
                    .and_then(|m| m.get(*inv_id))
                    .map(|inv| highest_built_in_role_rank(&inv.role, &inv.roles))
                    .unwrap_or(0);
                (target_rank > actor_rank).then_some(
                    "cannot revoke an invitation with a higher role than the actor holds",
                )
            }
            (Method::Put, ["members", mem_id, "roles"]) => {
                let target_rank = self
                    .members_by_org
                    .get(org_id)
                    .and_then(|m| m.get(*mem_id))
                    .map(|m| highest_built_in_role_rank(&m.role, &m.roles))
                    .unwrap_or(0);
                if target_rank > actor_rank {
                    return Some("cannot modify a member with a higher role than the actor holds");
                }
                let requested = requested_roles_from_body(body);
                exceeds_roles(&requested)
                    .then_some("cannot grant a role higher than the actor holds")
            }
            (Method::Delete, ["members", mem_id]) => {
                let target_rank = self
                    .members_by_org
                    .get(org_id)
                    .and_then(|m| m.get(*mem_id))
                    .map(|m| highest_built_in_role_rank(&m.role, &m.roles))
                    .unwrap_or(0);
                (target_rank > actor_rank)
                    .then_some("cannot remove a member with a higher role than the actor holds")
            }
            _ => None,
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn dispatch_admin_org(
        &mut self,
        method: Method,
        env_id: &str,
        org_id: &str,
        rest: &[&str],
        query: &HashMap<String, String>,
        request: &HttpRequest,
        audit_events: &[FakeRecordedAuditEvent],
    ) -> Option<std::result::Result<HttpResponse, TransportError>> {
        if let Some(refusal) = self.refused_actor(org_id, rest, query, request) {
            return Some(problem(403, "privilege_escalation_refused", refusal));
        }
        match (method, rest) {
            (Method::Get, ["members"]) => Some(json_resp(
                200,
                &OrgMemberListResponse {
                    environment_id: env_id.to_owned(),
                    organisation_id: org_id.to_owned(),
                    members: self
                        .members_by_org
                        .get(org_id)
                        .map(|m| m.values().cloned().collect())
                        .unwrap_or_default(),
                    invitations: self
                        .invites_by_org
                        .get(org_id)
                        .map(|m| m.values().cloned().collect())
                        .unwrap_or_default(),
                },
            )),
            (Method::Delete, ["members", mem_id]) => {
                if let Some(m) = self.members_by_org.get_mut(org_id) {
                    m.remove(*mem_id);
                }
                Some(no_content())
            }
            (Method::Put, ["members", mem_id, "roles"]) => {
                let req: OrgMemberRolesUpdateRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let roles = if !req.roles.is_empty() {
                    req.roles
                } else if let Some(r) = &req.role {
                    vec![r.clone()]
                } else {
                    vec![]
                };
                let role = req
                    .role
                    .or_else(|| roles.first().cloned())
                    .unwrap_or_else(|| "member".to_owned());
                if let Some(m) = self
                    .members_by_org
                    .get_mut(org_id)
                    .and_then(|map| map.get_mut(*mem_id))
                {
                    m.role = role.clone();
                    m.roles = roles.clone();
                }
                Some(json_resp(
                    200,
                    &OrgMemberRolesResponse {
                        membership_id: (*mem_id).to_owned(),
                        organisation_id: org_id.to_owned(),
                        role,
                        roles,
                        permissions: vec![],
                    },
                ))
            }
            (Method::Post, ["invitations"]) => {
                let req: OrgInvitationCreateRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let id = self.next_id("01950000-0000-7000-8500");
                let role = req
                    .role
                    .or_else(|| req.roles.first().cloned())
                    .unwrap_or_else(|| "member".to_owned());
                let roles = if req.roles.is_empty() {
                    vec![role.clone()]
                } else {
                    req.roles
                };
                let inv = OrgInvitation {
                    invitation_id: id.clone(),
                    email: req.email,
                    role,
                    roles,
                    state: "pending".to_owned(),
                    expires_at: self.clock.iso_in(3 * DAY),
                    created_at: self.clock.iso(),
                };
                self.invites_by_org
                    .entry(org_id.to_owned())
                    .or_default()
                    .insert(id.clone(), inv.clone());
                Some(json_resp(
                    201,
                    &OrgInvitationCreated {
                        invitation: inv,
                        invite_token: format!("fake-invite-token-{id}"),
                        expires_at: self.clock.iso_in(3 * DAY),
                    },
                ))
            }
            (Method::Delete, ["invitations", inv_id]) => {
                if let Some(m) = self.invites_by_org.get_mut(org_id) {
                    m.remove(*inv_id);
                }
                Some(no_content())
            }
            (Method::Post, ["api-keys"]) => {
                let req: CreateKeyRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let id = self.next_id("01950000-0000-7000-8600");
                let raw_key = format!("ck_test_{:016}", self.seq);
                let summary = KeySummary {
                    id: id.clone(),
                    environment_id: env_id.to_owned(),
                    organisation_id: org_id.to_owned(),
                    name: req.name,
                    key_prefix: raw_key[..12].to_owned(),
                    scopes: req.scopes,
                    created_by: req.actor_subject.unwrap_or_default(),
                    expires_at: req.expires_at,
                    revoked_at: None,
                    last_used_at: None,
                    created_at: self.clock.iso(),
                };
                self.api_keys_by_org
                    .entry(org_id.to_owned())
                    .or_default()
                    .insert(
                        id.clone(),
                        FakeApiKeyEntry {
                            summary: summary.clone(),
                            revoked: false,
                        },
                    );
                self.api_key_by_raw
                    .insert(raw_key.clone(), (org_id.to_owned(), id));
                Some(json_resp(
                    201,
                    &CreatedKeyResponse {
                        key: summary,
                        raw_key,
                    },
                ))
            }
            (Method::Get, ["api-keys"]) => Some(json_resp(
                200,
                &KeyListResponse {
                    environment_id: env_id.to_owned(),
                    organisation_id: org_id.to_owned(),
                    keys: self
                        .api_keys_by_org
                        .get(org_id)
                        .map(|m| m.values().map(|e| e.summary.clone()).collect())
                        .unwrap_or_default(),
                },
            )),
            (Method::Delete, ["api-keys", key_id]) => {
                if let Some(entry) = self
                    .api_keys_by_org
                    .get_mut(org_id)
                    .and_then(|m| m.get_mut(*key_id))
                {
                    entry.revoked = true;
                    entry.summary.revoked_at = Some(self.clock.iso());
                }
                Some(no_content())
            }
            (Method::Get, ["audit-events"]) => {
                let action_filter = query.get("action").map(String::as_str).unwrap_or("");
                let events = audit_events
                    .iter()
                    .filter(|e| action_filter.is_empty() || e.event.action == action_filter)
                    .map(|e| OrgAuditEvent {
                        event_id: e.event.event_id.clone(),
                        actor_subject: e.event.actor_subject.clone(),
                        action: e.event.action.clone(),
                        resource_type: e.event.resource_type.clone(),
                        resource_id: e.event.resource_id.clone(),
                        outcome: e.event.outcome.as_str().to_owned(),
                        changed_fields: e.event.changed_fields.clone(),
                        occurred_at: Some(e.event.occurred_at.clone()),
                        created_at: self.clock.iso(),
                    })
                    .collect();
                Some(json_resp(
                    200,
                    &OrgAuditListResponse {
                        environment_id: env_id.to_owned(),
                        organisation_id: org_id.to_owned(),
                        events,
                    },
                ))
            }
            (Method::Get, ["plan"]) => {
                let sub = self
                    .org_plans
                    .get(org_id)
                    .cloned()
                    .unwrap_or_else(|| OrgSubscription {
                        id: self.next_id("01950000-0000-7000-8750"),
                        environment_id: env_id.to_owned(),
                        organisation_id: org_id.to_owned(),
                        plan_key: "free".to_owned(),
                        status: "active".to_owned(),
                        trial_ends_at: None,
                        current_period_end: None,
                        grace_ends_at: None,
                        created_at: self.clock.iso(),
                        updated_at: self.clock.iso(),
                    });
                let plan = self.plans.get(&sub.plan_key).cloned();
                Some(json_resp(
                    200,
                    &OrgPlanView {
                        subscription: sub,
                        plan,
                    },
                ))
            }
            (Method::Put, ["plan"]) => {
                let req: UpsertOrgPlanRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let sub = OrgSubscription {
                    id: self.next_id("01950000-0000-7000-8750"),
                    environment_id: env_id.to_owned(),
                    organisation_id: org_id.to_owned(),
                    plan_key: req.plan_key.clone(),
                    status: req
                        .status
                        .map(|s| s.as_str().to_owned())
                        .unwrap_or_else(|| "active".to_owned()),
                    trial_ends_at: req.trial_ends_at,
                    current_period_end: req.current_period_end,
                    grace_ends_at: req.grace_ends_at,
                    created_at: self.clock.iso(),
                    updated_at: self.clock.iso(),
                };
                self.org_plans.insert(org_id.to_owned(), sub.clone());
                let plan = self.plans.get(&sub.plan_key).cloned();
                Some(json_resp(
                    200,
                    &OrgPlanView {
                        subscription: sub,
                        plan,
                    },
                ))
            }
            (Method::Post, ["entitlements", "check"]) => {
                let req: EntitlementCheckRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let sub = self.org_plans.get(org_id);
                let plan_key = sub
                    .map(|s| s.plan_key.clone())
                    .unwrap_or_else(|| "free".to_owned());
                let status = sub
                    .map(|s| s.status.clone())
                    .unwrap_or_else(|| "active".to_owned());
                let plan = self.plans.get(&plan_key);
                let mut allowed = true;
                let mut reason = "allowed".to_owned();
                let mut limit = None;
                let mut remaining = None;
                if let (Some(feat), Some(p)) = (req.feature.as_deref(), plan)
                    && !p.features.iter().any(|f| f == feat)
                {
                    allowed = false;
                    reason = "feature_not_in_plan".to_owned();
                }
                if let (Some(lk), Some(p)) = (req.limit_key.as_deref(), plan)
                    && let Some(&lim) = p.limits.get(lk)
                {
                    let usage = req.current_usage.unwrap_or(0);
                    limit = Some(lim);
                    remaining = Some((lim - usage).max(0));
                    if usage >= lim {
                        allowed = false;
                        reason = "limit_exceeded".to_owned();
                    }
                }
                Some(json_resp(
                    200,
                    &EntitlementCheckResponse {
                        allowed,
                        reason,
                        plan_key,
                        status,
                        cache_ttl_seconds: 60,
                        limit,
                        remaining,
                    },
                ))
            }
            (Method::Get, ["feature-flags"]) => {
                let flags = self
                    .flags
                    .values()
                    .map(|fl| {
                        let (enabled, source) = match fl.org_overrides.get(org_id) {
                            Some(&val) => (val, "org_override"),
                            None => (fl.default_enabled, "default"),
                        };
                        EvaluatedFeatureFlag {
                            flag_key: fl.flag_key.clone(),
                            enabled,
                            source: source.to_owned(),
                            description: fl.description.clone(),
                        }
                    })
                    .collect();
                Some(json_resp(
                    200,
                    &OrgFeatureFlagsResponse {
                        environment_id: env_id.to_owned(),
                        organisation_id: org_id.to_owned(),
                        flags,
                    },
                ))
            }
            _ => None,
        }
    }

    fn dispatch_notifications(
        &mut self,
        method: Method,
        segments: &[&str],
        query: &HashMap<String, String>,
        request: &HttpRequest,
    ) -> Option<std::result::Result<HttpResponse, TransportError>> {
        match (method, segments) {
            (Method::Post, ["v1", "notifications", "environments", env_id, "notify"]) => {
                let req: NotifyRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let result = self.route_notify(env_id, req);
                Some(json_resp(200, &result))
            }
            (Method::Get, ["v1", "notifications", "environments", _, "inbox", sub]) => {
                let unread_only = query.get("unreadOnly").map(String::as_str) == Some("true");
                let list = self.inbox_by_sub.get(*sub).cloned().unwrap_or_default();
                let unread_count = list.iter().filter(|it| it.read_at.is_none()).count() as i64;
                let items = if unread_only {
                    list.into_iter().filter(|it| it.read_at.is_none()).collect()
                } else {
                    list
                };
                Some(json_resp(
                    200,
                    &InboxResponse {
                        items,
                        unread_count,
                    },
                ))
            }
            (
                Method::Post,
                [
                    "v1",
                    "notifications",
                    "environments",
                    _,
                    "inbox",
                    sub,
                    "read-all",
                ],
            ) => {
                let mut count = 0i64;
                if let Some(list) = self.inbox_by_sub.get_mut(*sub) {
                    for it in list {
                        if it.read_at.is_none() {
                            it.read_at = Some(self.clock.iso());
                            count += 1;
                        }
                    }
                }
                Some(json_resp(
                    200,
                    &MarkAllReadResult {
                        updated_count: count,
                        read_at: self.clock.iso(),
                    },
                ))
            }
            (
                Method::Post,
                [
                    "v1",
                    "notifications",
                    "environments",
                    _,
                    "inbox",
                    sub,
                    nid,
                    "read",
                ],
            ) => {
                if let Some(list) = self.inbox_by_sub.get_mut(*sub) {
                    for it in list {
                        if it.id == *nid {
                            it.read_at = Some(self.clock.iso());
                        }
                    }
                }
                Some(json_resp(
                    200,
                    &MarkReadResult {
                        notification_id: (*nid).to_owned(),
                        read_at: self.clock.iso(),
                    },
                ))
            }
            (
                Method::Get,
                [
                    "v1",
                    "notifications",
                    "environments",
                    env_id,
                    "preferences",
                    sub,
                ],
            ) => {
                let prefs = self.prefs_by_sub.get(*sub).cloned().unwrap_or_else(|| {
                    NotificationPreferences {
                        environment_id: (*env_id).to_owned(),
                        recipient_subject: (*sub).to_owned(),
                        quiet_hours_enabled: false,
                        quiet_hours_start: None,
                        quiet_hours_end: None,
                        timezone: "UTC".to_owned(),
                        locale: "en".to_owned(),
                        channel_prefs: BTreeMap::new(),
                        updated_at: self.clock.iso(),
                    }
                });
                Some(json_resp(200, &prefs))
            }
            (
                Method::Put,
                [
                    "v1",
                    "notifications",
                    "environments",
                    env_id,
                    "preferences",
                    sub,
                ],
            ) => {
                let req: UpdatePreferencesRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let prefs = NotificationPreferences {
                    environment_id: (*env_id).to_owned(),
                    recipient_subject: (*sub).to_owned(),
                    quiet_hours_enabled: req.quiet_hours_enabled,
                    quiet_hours_start: req.quiet_hours_start,
                    quiet_hours_end: req.quiet_hours_end,
                    timezone: req.timezone,
                    locale: req.locale.unwrap_or_else(|| "en".to_owned()),
                    channel_prefs: req.channel_prefs,
                    updated_at: self.clock.iso(),
                };
                self.prefs_by_sub.insert((*sub).to_owned(), prefs.clone());
                Some(json_resp(200, &prefs))
            }
            (Method::Post, ["v1", "notifications", "environments", env_id, "jobs"]) => {
                let req: EnqueueJobRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                Some(self.enqueue_job(env_id, req))
            }
            (Method::Get, ["v1", "notifications", "environments", _, "jobs"]) => Some(json_resp(
                200,
                &ListJobsResponse {
                    jobs: self.jobs.values().cloned().collect(),
                },
            )),
            (
                Method::Get,
                [
                    "v1",
                    "notifications",
                    "environments",
                    _,
                    "jobs",
                    "signing-secret",
                ],
            ) => Some(json_resp(200, &self.job_secret())),
            (
                Method::Post,
                [
                    "v1",
                    "notifications",
                    "environments",
                    _,
                    "jobs",
                    "signing-secret",
                    "rotate",
                ],
            ) => {
                let req: RotateSigningSecretRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                Some(self.rotate_job_secret(req))
            }
            (Method::Get, ["v1", "notifications", "environments", _, "jobs", job_id]) => {
                match self.jobs.get(*job_id) {
                    Some(j) => Some(json_resp(200, j)),
                    None => Some(not_found("job not found")),
                }
            }
            (
                Method::Post,
                [
                    "v1",
                    "notifications",
                    "environments",
                    _,
                    "jobs",
                    job_id,
                    action,
                ],
            ) if *action == "cancel" || *action == "retry" => match self.jobs.get_mut(*job_id) {
                Some(job) if *action == "cancel" => Some(cancel_job(job, self.clock.iso())),
                Some(job) => Some(retry_job(job, self.clock.iso())),
                None => Some(not_found("job not found")),
            },
            (
                _,
                [
                    "v1",
                    "notifications",
                    "environments",
                    env_id,
                    "organisations",
                    org_id,
                    "webhooks",
                    rest @ ..,
                ],
            ) => self.dispatch_webhooks(method, env_id, org_id, rest, request),
            _ => None,
        }
    }

    fn dispatch_webhooks(
        &mut self,
        method: Method,
        env_id: &str,
        org_id: &str,
        rest: &[&str],
        request: &HttpRequest,
    ) -> Option<std::result::Result<HttpResponse, TransportError>> {
        match (method, rest) {
            (Method::Post, []) => {
                let req: CreateWebhookRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let id = self.next_id("01950000-0000-7000-8b00");
                let secret = format!("whsec_fake_{:012}", self.seq);
                let wh = CustomerWebhook {
                    id: id.clone(),
                    environment_id: env_id.to_owned(),
                    organisation_id: org_id.to_owned(),
                    url: req.url,
                    events: req.events,
                    enabled: req.enabled.unwrap_or(true),
                    created_at: self.clock.iso(),
                    updated_at: self.clock.iso(),
                };
                self.webhooks_by_org
                    .entry(org_id.to_owned())
                    .or_default()
                    .insert(
                        id,
                        FakeWebhookEntry {
                            webhook: wh.clone(),
                            signing_secret: secret.clone(),
                        },
                    );
                Some(json_resp(
                    201,
                    &CreateWebhookResponse {
                        id: wh.id,
                        environment_id: wh.environment_id,
                        organisation_id: wh.organisation_id,
                        url: wh.url,
                        events: wh.events,
                        enabled: wh.enabled,
                        signing_secret: secret,
                        created_at: wh.created_at,
                        updated_at: wh.updated_at,
                    },
                ))
            }
            (Method::Get, []) => Some(json_resp(
                200,
                &ListWebhooksResponse {
                    webhooks: self
                        .webhooks_by_org
                        .get(org_id)
                        .map(|m| m.values().map(|e| e.webhook.clone()).collect())
                        .unwrap_or_default(),
                },
            )),
            (Method::Post, ["emit"]) => {
                let req: EmitWebhookRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                if has_nul(req.event_id.as_deref()) {
                    return Some(invalid(
                        "invalid customer webhook request: eventId must not contain a NUL character",
                    ));
                }
                if payload_has_nul(&req.payload) {
                    return Some(invalid(
                        "invalid customer webhook request: payload must not contain a NUL character",
                    ));
                }
                let event_id = req
                    .event_id
                    .unwrap_or_else(|| self.next_id("01950000-0000-7000-8c00"));
                let matched_ids: Vec<String> = self
                    .webhooks_by_org
                    .get(org_id)
                    .map(|m| {
                        m.values()
                            .filter(|e| {
                                e.webhook.enabled
                                    && (e.webhook.events.iter().any(|ev| ev == &req.event_type)
                                        || e.webhook.events.iter().any(|ev| ev == "*"))
                            })
                            .map(|e| e.webhook.id.clone())
                            .collect()
                    })
                    .unwrap_or_default();
                let mut deliveries = Vec::new();
                for wid in matched_ids {
                    let did = self.next_id("01950000-0000-7000-8d00");
                    let del = WebhookDelivery {
                        id: did.clone(),
                        environment_id: env_id.to_owned(),
                        organisation_id: org_id.to_owned(),
                        webhook_id: wid,
                        event_type: req.event_type.clone(),
                        event_id: event_id.clone(),
                        payload: req.payload.clone(),
                        status: "delivered".to_owned(),
                        attempts: 1,
                        last_status_code: Some(200),
                        last_error: None,
                        next_attempt_at: None,
                        delivered_at: Some(self.clock.iso()),
                        created_at: self.clock.iso(),
                    };
                    self.deliveries_by_id.insert(did, del.clone());
                    deliveries.push(del);
                }
                Some(json_resp(
                    202,
                    &EmitWebhookResponse {
                        event_id,
                        matched_count: deliveries.len() as i64,
                        deliveries,
                    },
                ))
            }
            (Method::Patch, [wid]) => {
                let req: UpdateWebhookRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let next_seq = self.seq + 1;
                let Some(entry) = self
                    .webhooks_by_org
                    .get_mut(org_id)
                    .and_then(|m| m.get_mut(*wid))
                else {
                    return Some(not_found("webhook not found"));
                };
                if let Some(u) = req.url {
                    entry.webhook.url = u;
                }
                if !req.events.is_empty() {
                    entry.webhook.events = req.events;
                }
                if let Some(en) = req.enabled {
                    entry.webhook.enabled = en;
                }
                let rotated = if req.rotate_secret == Some(true) {
                    let s = format!("whsec_rotated_{next_seq}");
                    entry.signing_secret = s.clone();
                    Some(s)
                } else {
                    None
                };
                Some(json_resp(
                    200,
                    &UpdateWebhookResponse {
                        id: entry.webhook.id.clone(),
                        environment_id: entry.webhook.environment_id.clone(),
                        organisation_id: entry.webhook.organisation_id.clone(),
                        url: entry.webhook.url.clone(),
                        events: entry.webhook.events.clone(),
                        enabled: entry.webhook.enabled,
                        signing_secret: rotated,
                        created_at: entry.webhook.created_at.clone(),
                        updated_at: self.clock.iso(),
                    },
                ))
            }
            (Method::Delete, [wid]) => {
                if let Some(m) = self.webhooks_by_org.get_mut(org_id) {
                    m.remove(*wid);
                }
                Some(no_content())
            }
            (Method::Get, [wid, "deliveries"]) => {
                let deliveries = self
                    .deliveries_by_id
                    .values()
                    .filter(|d| d.webhook_id == *wid)
                    .cloned()
                    .collect();
                Some(json_resp(200, &ListDeliveriesResponse { deliveries }))
            }
            (Method::Post, ["deliveries", did, "replay"]) => {
                match self.deliveries_by_id.get_mut(*did) {
                    Some(d) => {
                        d.attempts += 1;
                        Some(json_resp(200, d))
                    }
                    None => Some(not_found("delivery not found")),
                }
            }
            _ => None,
        }
    }

    fn dispatch_processing(
        &mut self,
        method: Method,
        segments: &[&str],
        query: &HashMap<String, String>,
        request: &HttpRequest,
    ) -> Option<std::result::Result<HttpResponse, TransportError>> {
        match (method, segments) {
            (
                Method::Post,
                [
                    "api",
                    "v1",
                    "processing",
                    "environments",
                    _,
                    "pdf",
                    "templates",
                ],
            ) => {
                let req: PublishPDFTemplateRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let ver = self
                    .pdf_templates
                    .iter()
                    .filter(|t| t.template_key == req.template_key)
                    .map(|t| t.version)
                    .max()
                    .unwrap_or(0)
                    + 1;
                let rec = TemplateRecord {
                    template_key: req.template_key,
                    version: ver,
                    name: req.name,
                    html_template: req.html_template,
                    created_at: self.clock.iso(),
                };
                self.pdf_templates.push(rec.clone());
                Some(json_resp(201, &rec))
            }
            (
                Method::Get,
                [
                    "api",
                    "v1",
                    "processing",
                    "environments",
                    _,
                    "pdf",
                    "templates",
                ],
            ) => {
                let flt = query.get("templateKey").map(String::as_str).unwrap_or("");
                let templates = self
                    .pdf_templates
                    .iter()
                    .filter(|t| flt.is_empty() || t.template_key == flt)
                    .cloned()
                    .collect();
                Some(json_resp(200, &ListPDFTemplatesResponse { templates }))
            }
            (
                Method::Post,
                [
                    "api",
                    "v1",
                    "processing",
                    "environments",
                    _,
                    "pdf",
                    "render",
                ],
            ) => {
                let req: RenderPDFRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let pdf = b"%PDF-1.4\n%fake-pdf\n%%EOF\n";
                let filename = req
                    .filename
                    .unwrap_or_else(|| format!("{}.pdf", req.template_key));
                Some(json_resp(
                    200,
                    &RenderPDFResponse {
                        template_key: req.template_key,
                        version: req.version.unwrap_or(1),
                        filename,
                        content_type: "application/pdf".to_owned(),
                        byte_size: pdf.len() as i64,
                        pdf_base64: Some(BASE64_STANDARD.encode(pdf)),
                        file: None,
                    },
                ))
            }
            (
                _,
                [
                    "api",
                    "v1",
                    "processing",
                    "environments",
                    _,
                    "organisations",
                    org_id,
                    rest @ ..,
                ],
            ) => self.dispatch_processing_org(method, org_id, rest, request),
            _ => None,
        }
    }

    fn dispatch_processing_org(
        &mut self,
        method: Method,
        org_id: &str,
        rest: &[&str],
        request: &HttpRequest,
    ) -> Option<std::result::Result<HttpResponse, TransportError>> {
        match (method, rest) {
            (Method::Put, ["search", "documents"]) => {
                let req: IndexSearchDocumentsRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                if req
                    .documents
                    .iter()
                    .any(|d| d.required_permissions.is_none())
                {
                    let detail = "every document must set requiredPermissions; use [] to show it to the whole organisation";
                    return Some(problem(422, "search_permissions_required", detail));
                }
                let count = req.documents.len() as i64;
                let store = self
                    .search_docs_by_org
                    .entry(org_id.to_owned())
                    .or_default();
                for d in req.documents {
                    store.insert(d.doc_id.clone(), d);
                }
                Some(json_resp(
                    200,
                    &IndexSearchDocumentsResponse { indexed: count },
                ))
            }
            (Method::Delete, ["search", "documents", doc_id]) => {
                if let Some(store) = self.search_docs_by_org.get_mut(org_id) {
                    store.remove(*doc_id);
                }
                Some(no_content())
            }
            (Method::Post, ["search", "query"]) => {
                let req: SearchQueryRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let needle = req.query.to_lowercase();
                let hits: Vec<Hit> = self
                    .search_docs_by_org
                    .get(org_id)
                    .map(|store| {
                        store
                            .values()
                            .filter(|d| {
                                (req.entity_types.is_empty()
                                    || req.entity_types.contains(&d.entity_type))
                                    && d.required_permissions
                                        .iter()
                                        .flatten()
                                        .all(|p| req.caller_permissions.contains(p))
                                    && (needle.is_empty()
                                        || format!("{} {}", d.title, d.body)
                                            .to_lowercase()
                                            .contains(&needle))
                            })
                            .map(|d| Hit {
                                doc_id: d.doc_id.clone(),
                                entity_type: d.entity_type.clone(),
                                title: d.title.clone(),
                                snippet: d.body.clone(),
                                score: 1.0,
                                metadata: d.metadata.clone(),
                                updated_at: self.clock.iso(),
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                let total = hits.len() as i64;
                Some(json_resp(200, &QueryResult { hits, total }))
            }
            (Method::Post, ["imports"]) => {
                let req: CreateCSVImportRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let id = self.next_id("01950000-0000-7000-8e00");
                let lines: Vec<&str> = req.csv_content.lines().filter(|l| !l.is_empty()).collect();
                let headers: Vec<String> = lines
                    .first()
                    .map(|l| l.split(',').map(str::to_owned).collect())
                    .unwrap_or_default();
                let rows: Vec<RowRecord> = lines
                    .iter()
                    .skip(1)
                    .enumerate()
                    .map(|(idx, line)| {
                        let vals: Vec<&str> = line.split(',').collect();
                        let mut raw = BTreeMap::new();
                        let mut mapped = BTreeMap::new();
                        for (j, h) in headers.iter().enumerate() {
                            let val = vals.get(j).copied().unwrap_or("");
                            raw.insert(h.clone(), val.to_owned());
                            mapped.insert(h.clone(), Value::String(val.to_owned()));
                        }
                        RowRecord {
                            row_number: (idx + 1) as i64,
                            raw,
                            mapped,
                            errors: vec![],
                            valid: true,
                        }
                    })
                    .collect();
                let total = rows.len() as i64;
                let detail = ImportDetail {
                    import_id: id.clone(),
                    filename: req.filename,
                    status: "staged".to_owned(),
                    headers,
                    mapping: req.mapping,
                    schema: req.schema,
                    total_rows: total,
                    valid_rows: total,
                    error_rows: 0,
                    rows,
                    committed_at: None,
                    undone_at: None,
                    created_at: self.clock.iso(),
                    updated_at: self.clock.iso(),
                };
                self.imports_by_org
                    .entry(org_id.to_owned())
                    .or_default()
                    .insert(id, detail.clone());
                Some(json_resp(201, &detail))
            }
            (Method::Get, ["imports", imp_id]) => {
                match self.imports_by_org.get(org_id).and_then(|m| m.get(*imp_id)) {
                    Some(d) => Some(json_resp(200, d)),
                    None => Some(not_found("import not found")),
                }
            }
            (Method::Put, ["imports", imp_id, "mapping"]) => {
                let req: UpdateCSVMappingRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let Some(d) = self
                    .imports_by_org
                    .get_mut(org_id)
                    .and_then(|m| m.get_mut(*imp_id))
                else {
                    return Some(not_found("import not found"));
                };
                d.mapping = req.mapping;
                Some(json_resp(200, &summary_from_detail(d)))
            }
            (Method::Patch, ["imports", imp_id, "rows"]) => {
                let _req: PatchCSVRowsRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let Some(d) = self
                    .imports_by_org
                    .get_mut(org_id)
                    .and_then(|m| m.get_mut(*imp_id))
                else {
                    return Some(not_found("import not found"));
                };
                Some(json_resp(200, &summary_from_detail(d)))
            }
            (Method::Post, ["imports", imp_id, "commit"]) => {
                let batch_id = self.next_id("01950000-0000-7000-8f00");
                let Some(d) = self
                    .imports_by_org
                    .get_mut(org_id)
                    .and_then(|m| m.get_mut(*imp_id))
                else {
                    return Some(not_found("import not found"));
                };
                d.status = "committed".to_owned();
                d.committed_at = Some(self.clock.iso());
                Some(json_resp(
                    200,
                    &CommitResult {
                        import_id: (*imp_id).to_owned(),
                        batch_id,
                        status: "committed".to_owned(),
                        committed_rows: d.valid_rows,
                        skipped_rows: d.error_rows,
                        committed_at: self.clock.iso(),
                    },
                ))
            }
            (Method::Post, ["imports", imp_id, "undo"]) => {
                let Some(d) = self
                    .imports_by_org
                    .get_mut(org_id)
                    .and_then(|m| m.get_mut(*imp_id))
                else {
                    return Some(not_found("import not found"));
                };
                d.status = "undone".to_owned();
                d.undone_at = Some(self.clock.iso());
                Some(json_resp(
                    200,
                    &UndoResult {
                        import_id: (*imp_id).to_owned(),
                        status: "undone".to_owned(),
                        undone_rows: d.valid_rows,
                        undone_at: self.clock.iso(),
                    },
                ))
            }
            (Method::Post, ["exports", "csv"]) => {
                let req: ProcessingCsvExportRequest = match parse_json(request) {
                    Ok(v) => v,
                    Err(e) => return Some(Err(e)),
                };
                let mut lines = vec![req.columns.join(",")];
                for row in &req.rows {
                    let vals: Vec<String> = req
                        .columns
                        .iter()
                        .map(|c| {
                            let raw = match row.get(c) {
                                Some(Value::String(s)) => s.clone(),
                                Some(other) => other.to_string(),
                                None => String::new(),
                            };
                            let safe = if req.neutralize_formulas
                                && raw.starts_with(['=', '+', '-', '@'])
                            {
                                format!("'{raw}")
                            } else {
                                raw
                            };
                            if safe.contains([',', '"', '\n']) {
                                format!("\"{}\"", safe.replace('"', "\"\""))
                            } else {
                                safe
                            }
                        })
                        .collect();
                    lines.push(vals.join(","));
                }
                let body = format!("{}\n", lines.join("\n"));
                Some(Ok(HttpResponse {
                    status: 200,
                    headers: vec![(
                        "content-type".to_owned(),
                        "text/csv; charset=utf-8".to_owned(),
                    )],
                    body: body.into_bytes(),
                }))
            }
            _ => None,
        }
    }

    fn route_notify(&mut self, env_id: &str, req: NotifyRequest) -> NotifyResult {
        let channels = resolve_candidate_channels(&req.preferred_channels);
        let prefs = self.prefs_by_sub.get(&req.recipient_subject).cloned();
        let urgent = req.urgent.unwrap_or(false);
        if let Some(quiet_end) = quiet_hours_window(prefs.as_ref(), self.clock.now())
            && !urgent
            && has_external_channel(&channels)
        {
            return self.defer_notify_quiet_hours(
                env_id,
                &req,
                prefs.as_ref(),
                &channels,
                quiet_end,
            );
        }
        self.dispatch_notify_immediate(env_id, &req, prefs.as_ref(), &channels)
    }

    fn defer_notify_quiet_hours(
        &mut self,
        env_id: &str,
        req: &NotifyRequest,
        prefs: Option<&NotificationPreferences>,
        channels: &[String],
        quiet_end: String,
    ) -> NotifyResult {
        let mut attempts = Vec::with_capacity(channels.len());
        let mut chosen_channel = String::new();
        let mut notification_id = String::new();
        let mut external_scheduled = false;
        let mut in_app_delivered = false;

        for ch in channels {
            if !channel_enabled(prefs, ch) {
                attempts.push(NotifyAttempt {
                    channel: ch.clone(),
                    outcome: "skipped".to_owned(),
                    delivery_id: None,
                    reason: Some("disabled_by_preference".to_owned()),
                });
                continue;
            }
            if ch == "in_app" {
                let item_id = self.insert_in_app(env_id, req);
                in_app_delivered = true;
                notification_id = item_id.clone();
                if chosen_channel.is_empty() {
                    chosen_channel = "in_app".to_owned();
                }
                attempts.push(NotifyAttempt {
                    channel: "in_app".to_owned(),
                    outcome: "delivered".to_owned(),
                    delivery_id: Some(item_id),
                    reason: None,
                });
                continue;
            }
            if ch == "email" || ch == "sms" {
                if external_scheduled {
                    continue;
                }
                if let Some(reason) = external_prereq_failure(req, ch) {
                    attempts.push(NotifyAttempt {
                        channel: ch.clone(),
                        outcome: "skipped".to_owned(),
                        delivery_id: None,
                        reason: Some(reason.to_owned()),
                    });
                    continue;
                }
                let delivery_id = self.next_id("01950000-0000-7000-8900");
                external_scheduled = true;
                if chosen_channel.is_empty() {
                    chosen_channel = ch.clone();
                }
                if notification_id.is_empty() {
                    notification_id = delivery_id.clone();
                }
                attempts.push(NotifyAttempt {
                    channel: ch.clone(),
                    outcome: "deferred_quiet_hours".to_owned(),
                    delivery_id: Some(delivery_id),
                    reason: Some("quiet_hours".to_owned()),
                });
                continue;
            }
            attempts.push(NotifyAttempt {
                channel: ch.clone(),
                outcome: "skipped".to_owned(),
                delivery_id: None,
                reason: Some("unsupported_channel".to_owned()),
            });
        }

        if external_scheduled {
            return NotifyResult {
                status: "deferred_quiet_hours".to_owned(),
                chosen_channel: Some(chosen_channel),
                notification_id: Some(notification_id),
                delayed_until: Some(quiet_end),
                attempts,
            };
        }
        if in_app_delivered {
            return NotifyResult {
                status: "delivered".to_owned(),
                chosen_channel: Some("in_app".to_owned()),
                notification_id: Some(notification_id),
                delayed_until: None,
                attempts,
            };
        }
        NotifyResult {
            status: "failed".to_owned(),
            chosen_channel: Some(String::new()),
            notification_id: Some(String::new()),
            delayed_until: None,
            attempts,
        }
    }

    fn dispatch_notify_immediate(
        &mut self,
        env_id: &str,
        req: &NotifyRequest,
        prefs: Option<&NotificationPreferences>,
        channels: &[String],
    ) -> NotifyResult {
        let mut attempts = Vec::with_capacity(channels.len());
        for ch in channels {
            if !channel_enabled(prefs, ch) {
                attempts.push(NotifyAttempt {
                    channel: ch.clone(),
                    outcome: "skipped".to_owned(),
                    delivery_id: None,
                    reason: Some("disabled_by_preference".to_owned()),
                });
                continue;
            }
            if ch == "in_app" {
                let item_id = self.insert_in_app(env_id, req);
                attempts.push(NotifyAttempt {
                    channel: "in_app".to_owned(),
                    outcome: "delivered".to_owned(),
                    delivery_id: Some(item_id.clone()),
                    reason: None,
                });
                return NotifyResult {
                    status: "delivered".to_owned(),
                    chosen_channel: Some("in_app".to_owned()),
                    notification_id: Some(item_id),
                    delayed_until: None,
                    attempts,
                };
            }
            if ch == "email" || ch == "sms" {
                if let Some(reason) = external_prereq_failure(req, ch) {
                    attempts.push(NotifyAttempt {
                        channel: ch.clone(),
                        outcome: "skipped".to_owned(),
                        delivery_id: None,
                        reason: Some(reason.to_owned()),
                    });
                    continue;
                }
                let delivery_id = self.next_id("01950000-0000-7000-8900");
                attempts.push(NotifyAttempt {
                    channel: ch.clone(),
                    outcome: "queued".to_owned(),
                    delivery_id: Some(delivery_id.clone()),
                    reason: None,
                });
                return NotifyResult {
                    status: "queued".to_owned(),
                    chosen_channel: Some(ch.clone()),
                    notification_id: Some(delivery_id),
                    delayed_until: None,
                    attempts,
                };
            }
            attempts.push(NotifyAttempt {
                channel: ch.clone(),
                outcome: "skipped".to_owned(),
                delivery_id: None,
                reason: Some("unsupported_channel".to_owned()),
            });
        }
        NotifyResult {
            status: "failed".to_owned(),
            chosen_channel: Some(String::new()),
            notification_id: Some(String::new()),
            delayed_until: None,
            attempts,
        }
    }

    fn insert_in_app(&mut self, env_id: &str, req: &NotifyRequest) -> String {
        let id = self.next_id("01950000-0000-7000-8900");
        let item = InAppNotification {
            id: id.clone(),
            environment_id: env_id.to_owned(),
            organisation_id: req.organisation_id.clone(),
            recipient_subject: req.recipient_subject.clone(),
            event_key: req.event_key.clone(),
            title: req.title.clone(),
            body: req.body.clone(),
            action_url: req.action_url.clone(),
            urgent: req.urgent.unwrap_or(false),
            metadata: BTreeMap::new(),
            read_at: None,
            archived_at: None,
            created_at: self.clock.iso(),
        };
        self.inbox_by_sub
            .entry(req.recipient_subject.clone())
            .or_default()
            .push(item);
        id
    }
}

fn resolve_candidate_channels(preferred: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    for raw in preferred {
        let ch = raw.trim();
        if !ch.is_empty() && !out.iter().any(|existing| existing == ch) {
            out.push(ch.to_owned());
        }
    }
    if out.is_empty() {
        vec!["in_app".to_owned(), "email".to_owned(), "sms".to_owned()]
    } else {
        out
    }
}

fn has_external_channel(channels: &[String]) -> bool {
    channels.iter().any(|ch| ch == "email" || ch == "sms")
}

fn channel_enabled(prefs: Option<&NotificationPreferences>, ch: &str) -> bool {
    let Some(prefs) = prefs else {
        return ch != "push";
    };
    prefs.channel_prefs.get(ch).copied().unwrap_or(ch != "push")
}

fn external_prereq_failure(req: &NotifyRequest, ch: &str) -> Option<&'static str> {
    let has_content =
        !req.template_key.as_deref().unwrap_or("").trim().is_empty() || !req.body.trim().is_empty();
    match ch {
        "email" => {
            if req
                .recipient_email
                .as_deref()
                .unwrap_or("")
                .trim()
                .is_empty()
            {
                return Some("missing_recipient_email");
            }
            if !has_content {
                return Some("missing_template");
            }
            None
        }
        "sms" => {
            if req
                .recipient_phone
                .as_deref()
                .unwrap_or("")
                .trim()
                .is_empty()
            {
                return Some("missing_recipient_phone");
            }
            if !has_content {
                return Some("missing_template");
            }
            None
        }
        _ => Some("unsupported_channel"),
    }
}

fn built_in_role_rank(role: &str) -> u8 {
    match role.trim().to_ascii_lowercase().as_str() {
        "viewer" => 1,
        "member" => 2,
        "administrator" => 3,
        _ => 0,
    }
}

fn highest_built_in_role_rank(primary: &str, roles: &[String]) -> u8 {
    roles
        .iter()
        .map(|r| built_in_role_rank(r))
        .fold(built_in_role_rank(primary), u8::max)
}

fn is_administrator(member: &OrgMember) -> bool {
    member.role.trim().eq_ignore_ascii_case("administrator")
        || member
            .roles
            .iter()
            .any(|r| r.trim().eq_ignore_ascii_case("administrator"))
}

fn can_manage_team(member: &OrgMember) -> bool {
    is_administrator(member)
        || member
            .permissions
            .iter()
            .any(|p| matches!(p.trim(), "team.manage" | "*"))
}

fn requested_roles_from_body(body: &Value) -> Vec<String> {
    let mut roles = Vec::new();
    if let Some(role) = body["role"].as_str().map(str::trim)
        && !role.is_empty()
    {
        roles.push(role.to_owned());
    }
    if let Some(arr) = body["roles"].as_array() {
        for item in arr {
            if let Some(role) = item.as_str().map(str::trim)
                && !role.is_empty()
            {
                roles.push(role.to_owned());
            }
        }
    }
    if roles.is_empty() {
        roles.push("member".to_owned());
    }
    roles
}

fn parse_clock(raw: &str) -> Option<(i8, i8)> {
    let trimmed = raw.trim();
    if trimmed.len() != 5 || trimmed.as_bytes()[2] != b':' {
        return None;
    }
    let hour: i8 = trimmed[..2].parse().ok()?;
    let minute: i8 = trimmed[3..].parse().ok()?;
    if !(0..=23).contains(&hour) || !(0..=59).contains(&minute) {
        return None;
    }
    Some((hour, minute))
}

fn quiet_hours_window(prefs: Option<&NotificationPreferences>, now: SystemTime) -> Option<String> {
    let prefs = prefs?;
    if !prefs.quiet_hours_enabled {
        return None;
    }
    let start_raw = prefs.quiet_hours_start.as_deref().unwrap_or("").trim();
    let end_raw = prefs.quiet_hours_end.as_deref().unwrap_or("").trim();
    if start_raw.is_empty() || end_raw.is_empty() {
        return Some(crate::rfc3339::format_rfc3339_utc(now + DAY / 3));
    }
    let (sh, sm) = parse_clock(start_raw)?;
    let (eh, em) = parse_clock(end_raw)?;
    let minutes = |hour: i8, minute: i8| i32::from(hour) * 60 + i32::from(minute);
    let (start_mins, end_mins) = (minutes(sh, sm), minutes(eh, em));
    if start_mins == end_mins {
        return None;
    }
    let zone = TimeZone::get(prefs.timezone.trim()).unwrap_or(TimeZone::UTC);
    let local = Timestamp::try_from(now)
        .ok()?
        .to_zoned_datetime(zone.clone());
    let now_mins = minutes(local.hour(), local.minute());
    let active = if start_mins < end_mins {
        now_mins >= start_mins && now_mins < end_mins
    } else {
        now_mins >= start_mins || now_mins < end_mins
    };
    if !active {
        return None;
    }
    let end_date = if now_mins < end_mins {
        local.date()
    } else {
        local.date().tomorrow().ok()?
    };
    let ends_at = end_date.at(eh, em, 0, 0).to_zoned_datetime(zone).ok()?;
    SystemTime::try_from(ends_at)
        .ok()
        .map(crate::rfc3339::format_rfc3339_utc)
}

fn summary_from_detail(d: &ImportDetail) -> ImportSummary {
    ImportSummary {
        import_id: d.import_id.clone(),
        filename: d.filename.clone(),
        status: d.status.clone(),
        headers: d.headers.clone(),
        mapping: d.mapping.clone(),
        schema: d.schema.clone(),
        total_rows: d.total_rows,
        valid_rows: d.valid_rows,
        error_rows: d.error_rows,
        committed_at: d.committed_at.clone(),
        undone_at: d.undone_at.clone(),
        created_at: d.created_at.clone(),
        updated_at: d.updated_at.clone(),
    }
}

fn parse_json<T: DeserializeOwned>(
    request: &HttpRequest,
) -> std::result::Result<T, TransportError> {
    let bytes = request.body.as_deref().unwrap_or(b"{}");
    serde_json::from_slice(bytes)
        .map_err(|err| TransportError::Failed(format!("fake parse json: {err}")))
}

fn json_resp<T: Serialize>(
    status: u16,
    body: &T,
) -> std::result::Result<HttpResponse, TransportError> {
    Ok(HttpResponse {
        status,
        headers: vec![("content-type".to_owned(), "application/json".to_owned())],
        body: serde_json::to_vec(body).unwrap_or_default(),
    })
}

fn no_content() -> std::result::Result<HttpResponse, TransportError> {
    Ok(HttpResponse {
        status: 204,
        headers: vec![],
        body: vec![],
    })
}

fn not_found(detail: &str) -> std::result::Result<HttpResponse, TransportError> {
    problem(404, "not_found", detail)
}

fn trimmed(text: Option<String>) -> Option<String> {
    text.map(|text| text.trim().to_owned())
        .filter(|text| !text.is_empty())
}

fn cancel_job(
    job: &mut DurableJob,
    now: String,
) -> std::result::Result<HttpResponse, TransportError> {
    match job.status.as_str() {
        "cancelled" => {}
        "queued" | "needs_attention" => {
            job.status = "cancelled".to_owned();
            job.updated_at = now;
        }
        status => {
            return job_conflict(
                DURABLE_JOB_NOT_CANCELLABLE_CODE,
                &format!(
                    "durable job state conflict: job in status \"{status}\" cannot be cancelled"
                ),
            );
        }
    }
    json_resp(200, job)
}

fn retry_job(
    job: &mut DurableJob,
    now: String,
) -> std::result::Result<HttpResponse, TransportError> {
    if job.status != "needs_attention" {
        return job_conflict(
            DURABLE_JOB_NOT_RETRYABLE_CODE,
            "durable job state conflict: only needs_attention jobs can be retried",
        );
    }
    job.status = "queued".to_owned();
    job.attempts = 0;
    job.last_error = None;
    job.run_after = now.clone();
    job.updated_at = now;
    json_resp(200, job)
}

/// A job or webhook request Custd's notification service cannot accept.
fn invalid(detail: &str) -> std::result::Result<HttpResponse, TransportError> {
    json_resp(422, &json!({ "success": false, "detail": detail }))
}

fn has_nul(text: Option<&str>) -> bool {
    text.is_some_and(|text| text.contains('\0'))
}

/// Whether any object key or string in a JSON payload holds a NUL.
fn payload_has_nul(payload: &BTreeMap<String, Value>) -> bool {
    payload
        .iter()
        .any(|(key, item)| has_nul(Some(key)) || value_has_nul(item))
}

fn value_has_nul(value: &Value) -> bool {
    match value {
        Value::String(text) => has_nul(Some(text)),
        Value::Array(items) => items.iter().any(value_has_nul),
        Value::Object(fields) => fields
            .iter()
            .any(|(key, item)| has_nul(Some(key)) || value_has_nul(item)),
        _ => false,
    }
}

/// A refused durable job call, as Custd's notification service answers it.
fn job_conflict(code: &str, detail: &str) -> std::result::Result<HttpResponse, TransportError> {
    json_resp(
        409,
        &json!({ "success": false, "code": code, "detail": detail }),
    )
}

fn problem(
    status: u16,
    code: &str,
    detail: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    json_resp(
        status,
        &json!({ "status": status, "code": code, "detail": detail }),
    )
}

#[cfg(test)]
mod tests {
    use std::time::UNIX_EPOCH;

    use serde::Deserialize;
    use serde_json::Map;

    use super::*;

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Fixture {
        environment_id: String,
        start_unix: u64,
        steps: Vec<Step>,
    }

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Step {
        name: String,
        #[serde(default)]
        advance_seconds: u64,
        set_job_status: Option<JobStatus>,
        request: StepRequest,
        response: StepResponse,
    }

    #[derive(Deserialize)]
    struct JobStatus {
        job: String,
        status: String,
    }

    #[derive(Deserialize)]
    struct StepRequest {
        method: String,
        path: String,
        body: Option<Value>,
    }

    #[derive(Deserialize)]
    struct StepResponse {
        status: u16,
        #[serde(default)]
        equals: Map<String, Value>,
        #[serde(default)]
        differs: Map<String, Value>,
        #[serde(default)]
        absent: Vec<String>,
        #[serde(default)]
        save: BTreeMap<String, String>,
    }

    fn fill(text: &str, saved: &BTreeMap<String, String>) -> String {
        saved.iter().fold(text.to_owned(), |text, (name, value)| {
            text.replace(&format!("{{{name}}}"), value)
        })
    }

    fn fill_value(value: &Value, saved: &BTreeMap<String, String>) -> Value {
        value
            .as_str()
            .map_or_else(|| value.clone(), |text| Value::from(fill(text, saved)))
    }

    fn call(fake: &mut FakeSteps2To6State, request: &StepRequest, path: &str) -> (u16, Value) {
        let method = if request.method == "GET" {
            Method::Get
        } else {
            Method::Post
        };
        let http = HttpRequest {
            method,
            url: path.to_owned(),
            headers: Vec::new(),
            body: request
                .body
                .as_ref()
                .map(|body| body.to_string().into_bytes()),
            timeout: None,
        };
        let segments: Vec<&str> = path.trim_start_matches('/').split('/').collect();
        let answer = fake
            .dispatch(method, &segments, &HashMap::new(), &http, &[])
            .expect("route")
            .expect("answer");
        let body = serde_json::from_slice(&answer.body).expect("json");
        (answer.status, body)
    }

    #[test]
    fn durable_jobs_answer_the_shared_contract() {
        run_contract(include_str!(
            "../../contract-fixtures/fake-durable-jobs.json"
        ));
    }

    #[test]
    fn customer_webhooks_answer_the_shared_contract() {
        run_contract(include_str!(
            "../../contract-fixtures/fake-customer-webhooks.json"
        ));
    }

    fn run_contract(fixture: &str) {
        let fixture: Fixture = serde_json::from_str(fixture).expect("fixture");
        assert!(!fixture.steps.is_empty());
        let mut now = UNIX_EPOCH + Duration::from_secs(fixture.start_unix);
        let mut fake = FakeSteps2To6State::default();
        let mut saved = BTreeMap::from([("environmentId".to_owned(), fixture.environment_id)]);
        for step in &fixture.steps {
            let (name, want) = (&step.name, &step.response);
            now += Duration::from_secs(step.advance_seconds);
            fake.clock = FakeClock(Arc::new(move || now));
            if let Some(change) = &step.set_job_status {
                assert!(fake.set_job_status(&fill(&change.job, &saved), &change.status));
            }
            let path = fill(&step.request.path, &saved);
            let (status, body) = call(&mut fake, &step.request, &path);

            assert_eq!(status, want.status, "{name}: {body}");
            for (field, value) in &want.equals {
                assert_eq!(body[field], fill_value(value, &saved), "{name}: {field}");
            }
            for (field, value) in &want.differs {
                assert!(body[field].is_string(), "{name}: {field}");
                assert_ne!(body[field], fill_value(value, &saved), "{name}: {field}");
            }
            for field in &want.absent {
                assert!(body.get(field).is_none(), "{name}: {field}");
            }
            for (key, field) in &want.save {
                let value = body[field].as_str().expect("saved field");
                saved.insert(key.clone(), value.to_owned());
            }
        }
    }
}
