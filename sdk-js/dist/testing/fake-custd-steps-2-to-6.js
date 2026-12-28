import { DURABLE_JOB_PROBLEM_CODES } from "../app-steps-2-to-6.js";
const json = (status, body) => ({
    status,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
});
const noContent = () => ({ status: 204, headers: {} });
const problem = (status, code, detail, request) => ({
    status,
    headers: { "content-type": "application/problem+json" },
    body: JSON.stringify({ status, code, detail, method: request.method, path: request.path }),
});
/** JSON with object keys in one order, so equal content gives equal text. */
const canonicalJson = (value) => JSON.stringify(value, (_key, item) => item !== null && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
    : item);
/** A job or webhook request Custd's notification service cannot accept. */
const invalid = (detail) => json(422, { success: false, detail });
/** Whether a string, or any string or object key inside a JSON value, holds a NUL. */
function hasNul(value) {
    if (typeof value === "string")
        return value.includes("\0");
    if (Array.isArray(value))
        return value.some(hasNul);
    if (value === null || typeof value !== "object")
        return false;
    return Object.entries(value).some(([key, item]) => hasNul(key) || hasNul(item));
}
/** A refused durable job call, as Custd's notification service answers it. */
const jobConflict = (code, detail) => json(409, { success: false, code, detail });
const notFound = (detail, request) => problem(404, "not_found", detail, request);
function splitPath(raw) {
    const trimmed = raw.replace(/^\/+|\/+$/g, "");
    return trimmed === "" ? [] : trimmed.split("/").map((p) => decodeURIComponent(p));
}
export class FakeSteps2To6Router {
    constructor(now, getAuditEvents) {
        this.now = now;
        this.getAuditEvents = getAuditEvents;
        this.membersByOrg = new Map();
        this.invitesByOrg = new Map();
        this.apiKeysByOrg = new Map();
        this.apiKeyByRaw = new Map();
        this.plans = new Map();
        this.orgPlans = new Map();
        this.flags = new Map();
        this.inboxBySub = new Map();
        this.prefsBySub = new Map();
        this.webhooksByOrg = new Map();
        this.deliveriesById = new Map();
        this.jobs = new Map();
        this.searchDocsByOrg = new Map();
        this.importsByOrg = new Map();
        this.pdfTemplates = [];
        this.jobSigningSecret = "jobsec_fake";
        this.seq = 0;
    }
    nextId(prefix) {
        this.seq += 1;
        return `${prefix}-${String(this.seq).padStart(12, "0")}`;
    }
    nowIso() {
        return new Date(this.now()).toISOString();
    }
    jobSigningSecretResponse() {
        const response = { signingSecret: this.jobSigningSecret };
        if (this.previousJobSigningSecret &&
            this.previousJobSigningSecretExpiresAtMs !== undefined &&
            this.previousJobSigningSecretExpiresAtMs > this.now()) {
            response.previousSigningSecret = this.previousJobSigningSecret;
            response.previousSigningSecretExpiresAt = new Date(this.previousJobSigningSecretExpiresAtMs).toISOString();
        }
        return response;
    }
    addOrgMember(orgId, member) {
        let org = this.membersByOrg.get(orgId);
        if (!org) {
            org = new Map();
            this.membersByOrg.set(orgId, org);
        }
        org.set(member.membershipId, { ...member, joinedAt: member.joinedAt || this.nowIso() });
    }
    handleAdminEnvironment(request, url) {
        const parts = splitPath(request.path.slice("/api/v1/admin/environments/".length));
        if (parts.length < 2)
            return null;
        const envId = parts[0];
        if (parts.length === 3 && parts[1] === "api-keys" && parts[2] === "verify" && request.method === "POST") {
            const body = (request.json ?? {});
            const entry = this.apiKeyByRaw.get(body.key ?? "");
            if (!entry)
                return json(200, { valid: false, reason: "not_found" });
            if (entry.revoked)
                return json(200, { valid: false, reason: "revoked" });
            return json(200, {
                valid: true,
                reason: "ok",
                keyId: entry.summary.id,
                environmentId: entry.summary.environmentId,
                organisationId: entry.summary.organisationId,
                name: entry.summary.name,
                scopes: entry.summary.scopes,
                expiresAt: entry.summary.expiresAt,
            });
        }
        if (parts.length === 2 && parts[1] === "plans" && request.method === "GET") {
            return json(200, { environmentId: envId, plans: [...this.plans.values()] });
        }
        if (parts.length === 3 && parts[1] === "plans" && request.method === "PUT") {
            const body = (request.json ?? {});
            const nowIso = this.nowIso();
            const plan = {
                id: this.nextId("01950000-0000-7000-8700"),
                environmentId: envId,
                planKey: parts[2],
                name: body.name,
                features: body.features ?? [],
                limits: body.limits ?? {},
                trialDays: body.trialDays ?? 0,
                monthlyPriceCents: body.monthlyPriceCents ?? 0,
                currency: body.currency ?? "USD",
                gracePeriodDays: body.gracePeriodDays ?? 7,
                failedPaymentAction: body.failedPaymentAction ?? "read_only",
                createdAt: nowIso,
                updatedAt: nowIso,
            };
            this.plans.set(parts[2], plan);
            return json(200, plan);
        }
        if (parts.length === 3 && parts[1] === "plans" && request.method === "DELETE") {
            if ([...this.orgPlans.values()].some((subscription) => subscription.planKey === parts[2])) {
                return problem(409, "plan_in_use", "An organisation is on this plan.", request);
            }
            this.plans.delete(parts[2]);
            return noContent();
        }
        if (parts.length === 2 && parts[1] === "feature-flags" && request.method === "GET") {
            return json(200, { environmentId: envId, flags: [...this.flags.values()] });
        }
        if (parts.length === 3 && parts[1] === "feature-flags" && request.method === "PUT") {
            const body = (request.json ?? {});
            const nowIso = this.nowIso();
            const flag = {
                id: this.nextId("01950000-0000-7000-8800"),
                environmentId: envId,
                flagKey: parts[2],
                description: body.description ?? "",
                defaultEnabled: body.defaultEnabled ?? false,
                orgOverrides: body.orgOverrides ?? {},
                rolloutPercent: body.rolloutPercent ?? 0,
                createdAt: nowIso,
                updatedAt: nowIso,
            };
            this.flags.set(parts[2], flag);
            return json(200, flag);
        }
        if (parts.length === 3 && parts[1] === "feature-flags" && request.method === "DELETE") {
            this.flags.delete(parts[2]);
            return noContent();
        }
        if (parts.length === 4 && parts[1] === "principals" && parts[3] === "organisations" && request.method === "GET") {
            const subject = parts[2];
            const orgs = [];
            for (const [orgId, members] of this.membersByOrg.entries()) {
                for (const m of members.values()) {
                    if (m.subject === subject) {
                        orgs.push({
                            organisationId: orgId,
                            slug: orgId,
                            name: orgId,
                            role: m.role,
                            roles: m.roles,
                            permissions: m.permissions,
                        });
                    }
                }
            }
            return json(200, { environmentId: envId, subject, organisations: orgs });
        }
        if (parts.length >= 4 && parts[1] === "organisations") {
            return this.handleAdminOrg(request, url, envId, parts[2], parts.slice(3));
        }
        return null;
    }
    /**
     * A server must name the person acting on members, invitations and keys. Team writes require an
     * active organisation member who can manage the team (administrator or holding `team.manage` /
     * `*`), bounded by their highest built-in role rank. A key cannot do more than a seeded member
     * holds; a person this fake was not told about is trusted for keys.
     */
    refuseActor(request, url, orgId, sub) {
        if (request.method === "GET" || !["members", "invitations", "api-keys"].includes(sub[0]))
            return null;
        const body = (request.json ?? {});
        const subject = (body.actorSubject ?? url.searchParams.get("actorSubject") ?? "").trim();
        if (!subject)
            return problem(403, "privilege_escalation_refused", "actorSubject is required", request);
        const actor = [...(this.membersByOrg.get(orgId)?.values() ?? [])].find((member) => member.subject === subject);
        if (sub[0] === "api-keys") {
            if (!actor || (actor.permissions ?? []).includes("*"))
                return null;
            const exceeds = (body.scopes ?? []).some((scope) => !(actor.permissions ?? []).includes(scope));
            return exceeds
                ? problem(403, "privilege_escalation_refused", "A key cannot do more than the person creating it.", request)
                : null;
        }
        return this.refuseTeamWrite(request, orgId, sub, actor);
    }
    refuseTeamWrite(request, orgId, sub, actor) {
        if (!actor) {
            return problem(403, "privilege_escalation_refused", "Actor must be an active member of this organisation.", request);
        }
        if (!canManageTeam(actor)) {
            return problem(403, "privilege_escalation_refused", "Actor is not permitted to manage this organisation's team.", request);
        }
        if (isAdministrator(actor))
            return null;
        return this.refuseTeamPrivilegeEscalation(request, orgId, sub, actor);
    }
    refuseTeamPrivilegeEscalation(request, orgId, sub, actor) {
        if (sub.length === 1 && sub[0] === "invitations" && request.method === "POST") {
            const body = (request.json ?? {});
            const requested = collectRequestedRoles(body.role, body.roles);
            if (exceedsActorRank(actor, requested)) {
                return problem(403, "privilege_escalation_refused", "Cannot invite a role that outranks the actor.", request);
            }
            return null;
        }
        if (sub.length === 2 && sub[0] === "invitations" && request.method === "DELETE") {
            const target = this.invitesByOrg.get(orgId)?.get(sub[1]);
            if (target && exceedsActorRank(actor, collectRoles(target.role, target.roles))) {
                return problem(403, "privilege_escalation_refused", "Cannot revoke an invitation that outranks the actor.", request);
            }
            return null;
        }
        if (sub.length === 3 && sub[0] === "members" && sub[2] === "roles" && request.method === "PUT") {
            const target = this.membersByOrg.get(orgId)?.get(sub[1]);
            if (target && exceedsActorRank(actor, collectRoles(target.role, target.roles))) {
                return problem(403, "privilege_escalation_refused", "Cannot update roles of a member who outranks the actor.", request);
            }
            const body = (request.json ?? {});
            const requested = collectRequestedRoles(body.role, body.roles);
            if (exceedsActorRank(actor, requested)) {
                return problem(403, "privilege_escalation_refused", "Cannot grant a role that outranks the actor.", request);
            }
            return null;
        }
        if (sub.length === 2 && sub[0] === "members" && request.method === "DELETE") {
            const target = this.membersByOrg.get(orgId)?.get(sub[1]);
            if (target && exceedsActorRank(actor, collectRoles(target.role, target.roles))) {
                return problem(403, "privilege_escalation_refused", "Cannot remove a member who outranks the actor.", request);
            }
            return null;
        }
        return null;
    }
    handleAdminOrg(request, url, envId, orgId, sub) {
        const refusal = this.refuseActor(request, url, orgId, sub);
        if (refusal)
            return refusal;
        if (sub.length === 1 && sub[0] === "members" && request.method === "GET") {
            return json(200, {
                environmentId: envId,
                organisationId: orgId,
                members: [...(this.membersByOrg.get(orgId)?.values() ?? [])],
                invitations: [...(this.invitesByOrg.get(orgId)?.values() ?? [])],
            });
        }
        if (sub.length === 2 && sub[0] === "members" && request.method === "DELETE") {
            this.membersByOrg.get(orgId)?.delete(sub[1]);
            return noContent();
        }
        if (sub.length === 3 && sub[0] === "members" && sub[2] === "roles" && request.method === "PUT") {
            const body = (request.json ?? {});
            const roles = body.roles?.length ? body.roles : body.role ? [body.role] : [];
            const role = body.role || roles[0] || "member";
            const existing = this.membersByOrg.get(orgId)?.get(sub[1]);
            if (existing) {
                existing.role = role;
                existing.roles = roles;
            }
            return json(200, { membershipId: sub[1], organisationId: orgId, role, roles, permissions: [] });
        }
        if (sub.length === 1 && sub[0] === "invitations" && request.method === "POST") {
            const body = (request.json ?? {});
            const nowIso = this.nowIso();
            const exp = new Date(this.now() + 72 * 3600 * 1000).toISOString();
            const id = this.nextId("01950000-0000-7000-8500");
            const role = body.role || body.roles?.[0] || "member";
            const invitation = {
                invitationId: id,
                email: body.email,
                role,
                roles: body.roles?.length ? body.roles : [role],
                state: "pending",
                expiresAt: exp,
                createdAt: nowIso,
            };
            let invMap = this.invitesByOrg.get(orgId);
            if (!invMap) {
                invMap = new Map();
                this.invitesByOrg.set(orgId, invMap);
            }
            invMap.set(id, invitation);
            return json(201, { invitation, inviteToken: `fake-invite-token-${id}`, expiresAt: exp });
        }
        if (sub.length === 2 && sub[0] === "invitations" && request.method === "DELETE") {
            this.invitesByOrg.get(orgId)?.delete(sub[1]);
            return noContent();
        }
        if (sub.length === 1 && sub[0] === "api-keys" && request.method === "POST") {
            const body = (request.json ?? {});
            const id = this.nextId("01950000-0000-7000-8600");
            const rawKey = `ck_test_${String(this.seq).padStart(16, "0")}`;
            const summary = {
                id,
                environmentId: envId,
                organisationId: orgId,
                name: body.name,
                keyPrefix: rawKey.slice(0, 12),
                scopes: body.scopes ?? [],
                createdBy: body.actorSubject ?? "",
                expiresAt: body.expiresAt,
                createdAt: this.nowIso(),
            };
            const entry = { summary, rawKey, revoked: false };
            let map = this.apiKeysByOrg.get(orgId);
            if (!map) {
                map = new Map();
                this.apiKeysByOrg.set(orgId, map);
            }
            map.set(id, entry);
            this.apiKeyByRaw.set(rawKey, entry);
            return json(201, { key: summary, rawKey });
        }
        if (sub.length === 1 && sub[0] === "api-keys" && request.method === "GET") {
            return json(200, {
                environmentId: envId,
                organisationId: orgId,
                keys: [...(this.apiKeysByOrg.get(orgId)?.values() ?? [])].map((e) => e.summary),
            });
        }
        if (sub.length === 2 && sub[0] === "api-keys" && request.method === "DELETE") {
            const entry = this.apiKeysByOrg.get(orgId)?.get(sub[1]);
            if (entry) {
                entry.revoked = true;
                entry.summary.revokedAt = this.nowIso();
            }
            return noContent();
        }
        if (sub.length === 1 && sub[0] === "audit-events" && request.method === "GET") {
            const action = url.searchParams.get("action");
            const events = this.getAuditEvents()
                .filter((e) => !action || e.event.action === action)
                .map((e) => ({
                eventId: e.event.eventId,
                actorSubject: e.event.actorSubject,
                action: e.event.action,
                resourceType: e.event.resourceType,
                resourceId: e.event.resourceId,
                outcome: e.event.outcome,
                createdAt: this.nowIso(),
            }));
            return json(200, { environmentId: envId, organisationId: orgId, events });
        }
        if (sub.length === 1 && sub[0] === "plan" && request.method === "GET") {
            const subscription = this.orgPlans.get(orgId) ?? {
                id: this.nextId("01950000-0000-7000-8750"),
                environmentId: envId,
                organisationId: orgId,
                planKey: "free",
                status: "active",
                createdAt: this.nowIso(),
                updatedAt: this.nowIso(),
            };
            return json(200, { subscription, plan: this.plans.get(subscription.planKey) });
        }
        if (sub.length === 1 && sub[0] === "plan" && request.method === "PUT") {
            const body = (request.json ?? {});
            const nowIso = this.nowIso();
            const subscription = {
                id: this.nextId("01950000-0000-7000-8750"),
                environmentId: envId,
                organisationId: orgId,
                planKey: body.planKey,
                status: body.status ?? "active",
                trialEndsAt: body.trialEndsAt,
                currentPeriodEnd: body.currentPeriodEnd,
                graceEndsAt: body.graceEndsAt,
                createdAt: nowIso,
                updatedAt: nowIso,
            };
            this.orgPlans.set(orgId, subscription);
            return json(200, { subscription, plan: this.plans.get(subscription.planKey) });
        }
        if (sub.length === 2 && sub[0] === "entitlements" && sub[1] === "check" && request.method === "POST") {
            const body = (request.json ?? {});
            const subRec = this.orgPlans.get(orgId);
            const planKey = subRec?.planKey ?? "free";
            const status = subRec?.status ?? "active";
            const plan = this.plans.get(planKey);
            let allowed = true;
            let reason = "allowed";
            let limit;
            let remaining;
            if (body.feature && plan && !plan.features.includes(body.feature)) {
                allowed = false;
                reason = "feature_not_in_plan";
            }
            if (body.limitKey && plan && plan.limits[body.limitKey] !== undefined) {
                limit = plan.limits[body.limitKey];
                const usage = body.currentUsage ?? 0;
                remaining = Math.max(0, limit - usage);
                if (usage >= limit) {
                    allowed = false;
                    reason = "limit_exceeded";
                }
            }
            return json(200, { allowed, reason, planKey, status, cacheTtlSeconds: 60, limit, remaining });
        }
        if (sub.length === 1 && sub[0] === "feature-flags" && request.method === "GET") {
            const flags = [...this.flags.values()].map((fl) => {
                const hasOverride = orgId in fl.orgOverrides;
                return {
                    flagKey: fl.flagKey,
                    enabled: hasOverride ? fl.orgOverrides[orgId] : fl.defaultEnabled,
                    source: hasOverride ? "org_override" : "default",
                    description: fl.description,
                };
            });
            return json(200, { environmentId: envId, organisationId: orgId, flags });
        }
        return null;
    }
    handleNotifications(request, url) {
        const parts = splitPath(request.path.slice("/v1/notifications/environments/".length));
        if (parts.length < 2)
            return null;
        const envId = parts[0];
        if (parts.length === 2 && parts[1] === "notify" && request.method === "POST") {
            const body = (request.json ?? {});
            return json(200, this.routeNotify(envId, body));
        }
        if (parts.length === 3 && parts[1] === "inbox" && request.method === "GET") {
            const list = this.inboxBySub.get(parts[2]) ?? [];
            const unreadOnly = url.searchParams.get("unreadOnly") === "true";
            const unreadCount = list.filter((it) => !it.readAt).length;
            const items = unreadOnly ? list.filter((it) => !it.readAt) : list;
            return json(200, { items, unreadCount });
        }
        if (parts.length === 4 && parts[1] === "inbox" && parts[3] === "read-all" && request.method === "POST") {
            const nowIso = this.nowIso();
            let updatedCount = 0;
            for (const it of this.inboxBySub.get(parts[2]) ?? []) {
                if (!it.readAt) {
                    it.readAt = nowIso;
                    updatedCount += 1;
                }
            }
            return json(200, { updatedCount, readAt: nowIso });
        }
        if (parts.length === 5 && parts[1] === "inbox" && parts[4] === "read" && request.method === "POST") {
            const nowIso = this.nowIso();
            for (const it of this.inboxBySub.get(parts[2]) ?? []) {
                if (it.id === parts[3])
                    it.readAt = nowIso;
            }
            return json(200, { notificationId: parts[3], readAt: nowIso });
        }
        if (parts.length === 3 && parts[1] === "preferences" && request.method === "GET") {
            const prefs = this.prefsBySub.get(parts[2]) ?? {
                environmentId: envId,
                recipientSubject: parts[2],
                quietHoursEnabled: false,
                timezone: "UTC",
                locale: "en",
                channelPrefs: {},
                updatedAt: this.nowIso(),
            };
            return json(200, prefs);
        }
        if (parts.length === 3 && parts[1] === "preferences" && request.method === "PUT") {
            const body = (request.json ?? {});
            const prefs = {
                environmentId: envId,
                recipientSubject: parts[2],
                quietHoursEnabled: body.quietHoursEnabled,
                quietHoursStart: body.quietHoursStart,
                quietHoursEnd: body.quietHoursEnd,
                timezone: body.timezone,
                locale: body.locale ?? "en",
                channelPrefs: body.channelPrefs ?? {},
                updatedAt: this.nowIso(),
            };
            this.prefsBySub.set(parts[2], prefs);
            return json(200, prefs);
        }
        if (parts.length === 2 && parts[1] === "jobs" && request.method === "POST") {
            const body = (request.json ?? {});
            return this.enqueueJob(envId, body);
        }
        if (parts.length === 2 && parts[1] === "jobs" && request.method === "GET") {
            return json(200, { jobs: [...this.jobs.values()] });
        }
        if (parts.length === 3 && parts[1] === "jobs" && parts[2] === "signing-secret" && request.method === "GET") {
            return json(200, this.jobSigningSecretResponse());
        }
        if (parts.length === 4 &&
            parts[1] === "jobs" &&
            parts[2] === "signing-secret" &&
            parts[3] === "rotate" &&
            request.method === "POST") {
            return this.rotateJobSigningSecret((request.json ?? {}));
        }
        if (parts.length === 3 && parts[1] === "jobs" && request.method === "GET") {
            const job = this.jobs.get(parts[2]);
            return job ? json(200, job) : notFound("job not found", request);
        }
        if (parts.length === 4 &&
            parts[1] === "jobs" &&
            (parts[3] === "cancel" || parts[3] === "retry") &&
            request.method === "POST") {
            const job = this.jobs.get(parts[2]);
            if (!job)
                return notFound("job not found", request);
            return parts[3] === "cancel" ? this.cancelJob(job) : this.retryJob(job);
        }
        if (parts.length >= 4 && parts[1] === "organisations" && parts[3] === "webhooks") {
            return this.handleWebhooks(request, envId, parts[2], parts.slice(4));
        }
        return null;
    }
    /** Puts a durable job in a status that only Custd's runner sets. */
    setJobStatus(jobId, status) {
        const job = this.jobs.get(jobId);
        if (!job)
            throw new Error(`fake custd has no durable job ${jobId}`);
        job.status = status;
        job.updatedAt = this.nowIso();
    }
    enqueueJob(envId, body) {
        if (hasNul(body.idempotencyKey) || hasNul(body.payload)) {
            return invalid("invalid durable job request: idempotencyKey and payload must not contain a NUL character");
        }
        const nowIso = this.nowIso();
        const idempotencyKey = body.idempotencyKey?.trim() || undefined;
        const payload = body.payload && Object.keys(body.payload).length > 0 ? body.payload : undefined;
        const wanted = {
            jobKey: body.jobKey.trim(),
            targetUrl: body.targetUrl.trim(),
            organisationId: body.organisationId?.trim() || undefined,
            payload,
        };
        const existing = idempotencyKey &&
            [...this.jobs.values()].find((job) => job.environmentId === envId && job.idempotencyKey === idempotencyKey);
        if (existing) {
            const { jobKey, targetUrl, organisationId, payload } = existing;
            return canonicalJson(wanted) === canonicalJson({ jobKey, targetUrl, organisationId, payload })
                ? json(200, existing)
                : jobConflict(DURABLE_JOB_PROBLEM_CODES.idempotencyConflict, "durable job idempotency key conflict");
        }
        const job = {
            id: this.nextId("01950000-0000-7000-8a00"),
            environmentId: envId,
            ...wanted,
            idempotencyKey,
            status: "queued",
            attempts: 0,
            maxAttempts: body.maxAttempts || 5,
            runAfter: body.runAfter ?? nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
        };
        this.jobs.set(job.id, job);
        return json(201, job);
    }
    cancelJob(job) {
        if (job.status === "cancelled")
            return json(200, job);
        if (job.status !== "queued" && job.status !== "needs_attention") {
            return jobConflict(DURABLE_JOB_PROBLEM_CODES.notCancellable, `durable job state conflict: job in status "${job.status}" cannot be cancelled`);
        }
        job.status = "cancelled";
        job.updatedAt = this.nowIso();
        return json(200, job);
    }
    retryJob(job) {
        if (job.status !== "needs_attention") {
            return jobConflict(DURABLE_JOB_PROBLEM_CODES.notRetryable, "durable job state conflict: only needs_attention jobs can be retried");
        }
        job.status = "queued";
        job.attempts = 0;
        job.lastError = undefined;
        job.runAfter = this.nowIso();
        job.updatedAt = job.runAfter;
        return json(200, job);
    }
    rotateJobSigningSecret(body) {
        const current = this.jobSigningSecretResponse();
        if (current.previousSigningSecret && !body.force && !body.revokePrevious) {
            return jobConflict(DURABLE_JOB_PROBLEM_CODES.signingSecretRotationInProgress, "signing_secret_rotation_in_progress: previous secret grace window is active; " +
                "pass force=true to overwrite or revokePrevious=true to revoke");
        }
        this.previousJobSigningSecret = body.revokePrevious ? undefined : current.signingSecret;
        this.previousJobSigningSecretExpiresAtMs = this.now() + 24 * 60 * 60 * 1000;
        this.jobSigningSecret = `jobsec_${this.nextId("rotated")}`;
        return json(200, this.jobSigningSecretResponse());
    }
    routeNotify(envId, req) {
        const channels = resolveCandidateChannels(req.preferredChannels);
        const prefs = this.prefsBySub.get(req.recipientSubject);
        const quiet = quietHoursWindow(prefs, this.now());
        if (quiet.active && !req.urgent && hasExternalChannel(channels)) {
            return this.deferNotifyForQuietHours(envId, req, prefs, channels, quiet.delayedUntilIso);
        }
        return this.dispatchNotifyImmediate(envId, req, prefs, channels);
    }
    deferNotifyForQuietHours(envId, req, prefs, channels, delayedUntil) {
        const attempts = [];
        let chosenChannel = "";
        let notificationId = "";
        let externalScheduled = false;
        let inAppDelivered = false;
        for (const ch of channels) {
            if (!channelEnabled(prefs, ch)) {
                attempts.push({ channel: ch, outcome: "skipped", reason: "disabled_by_preference" });
                continue;
            }
            if (ch === "in_app") {
                const itemId = this.insertInApp(envId, req);
                inAppDelivered = true;
                notificationId = itemId;
                if (!chosenChannel)
                    chosenChannel = "in_app";
                attempts.push({ channel: "in_app", outcome: "delivered", deliveryId: itemId });
                continue;
            }
            if (ch === "email" || ch === "sms") {
                if (externalScheduled)
                    continue;
                const reason = externalPrereqFailure(req, ch);
                if (reason) {
                    attempts.push({ channel: ch, outcome: "skipped", reason });
                    continue;
                }
                const deliveryId = this.nextId("01950000-0000-7000-8900");
                externalScheduled = true;
                if (!chosenChannel)
                    chosenChannel = ch;
                if (!notificationId)
                    notificationId = deliveryId;
                attempts.push({ channel: ch, outcome: "deferred_quiet_hours", reason: "quiet_hours", deliveryId });
                continue;
            }
            attempts.push({ channel: ch, outcome: "skipped", reason: "unsupported_channel" });
        }
        if (externalScheduled) {
            return { status: "deferred_quiet_hours", chosenChannel, notificationId, delayedUntil, attempts };
        }
        if (inAppDelivered) {
            return { status: "delivered", chosenChannel: "in_app", notificationId, attempts };
        }
        return { status: "failed", chosenChannel: "", notificationId: "", attempts };
    }
    dispatchNotifyImmediate(envId, req, prefs, channels) {
        const attempts = [];
        for (const ch of channels) {
            if (!channelEnabled(prefs, ch)) {
                attempts.push({ channel: ch, outcome: "skipped", reason: "disabled_by_preference" });
                continue;
            }
            if (ch === "in_app") {
                const itemId = this.insertInApp(envId, req);
                attempts.push({ channel: "in_app", outcome: "delivered", deliveryId: itemId });
                return { status: "delivered", chosenChannel: "in_app", notificationId: itemId, attempts };
            }
            if (ch === "email" || ch === "sms") {
                const reason = externalPrereqFailure(req, ch);
                if (reason) {
                    attempts.push({ channel: ch, outcome: "skipped", reason });
                    continue;
                }
                const deliveryId = this.nextId("01950000-0000-7000-8900");
                attempts.push({ channel: ch, outcome: "queued", deliveryId });
                return { status: "queued", chosenChannel: ch, notificationId: deliveryId, attempts };
            }
            attempts.push({ channel: ch, outcome: "skipped", reason: "unsupported_channel" });
        }
        return { status: "failed", chosenChannel: "", notificationId: "", attempts };
    }
    insertInApp(envId, req) {
        const id = this.nextId("01950000-0000-7000-8900");
        const item = {
            id,
            environmentId: envId,
            organisationId: req.organisationId,
            recipientSubject: req.recipientSubject,
            eventKey: req.eventKey,
            title: req.title,
            body: req.body,
            actionUrl: req.actionUrl,
            urgent: req.urgent ?? false,
            createdAt: this.nowIso(),
        };
        const list = this.inboxBySub.get(req.recipientSubject) ?? [];
        list.push(item);
        this.inboxBySub.set(req.recipientSubject, list);
        return id;
    }
    handleWebhooks(request, envId, orgId, rest) {
        if (rest.length === 0 && request.method === "POST") {
            const body = (request.json ?? {});
            const nowIso = this.nowIso();
            const id = this.nextId("01950000-0000-7000-8b00");
            const signingSecret = `whsec_fake_${String(this.seq).padStart(12, "0")}`;
            const webhook = {
                id,
                environmentId: envId,
                organisationId: orgId,
                url: body.url,
                events: body.events ?? [],
                enabled: body.enabled ?? true,
                createdAt: nowIso,
                updatedAt: nowIso,
            };
            let map = this.webhooksByOrg.get(orgId);
            if (!map) {
                map = new Map();
                this.webhooksByOrg.set(orgId, map);
            }
            map.set(id, { webhook, signingSecret });
            return json(201, { ...webhook, signingSecret });
        }
        if (rest.length === 0 && request.method === "GET") {
            return json(200, { webhooks: [...(this.webhooksByOrg.get(orgId)?.values() ?? [])].map((e) => e.webhook) });
        }
        if (rest.length === 1 && rest[0] === "emit" && request.method === "POST") {
            const body = (request.json ?? {});
            if (hasNul(body.eventId))
                return invalid("invalid customer webhook request: eventId must not contain a NUL character");
            if (hasNul(body.payload))
                return invalid("invalid customer webhook request: payload must not contain a NUL character");
            const eventId = body.eventId || this.nextId("01950000-0000-7000-8c00");
            const deliveries = [];
            for (const entry of this.webhooksByOrg.get(orgId)?.values() ?? []) {
                if (!entry.webhook.enabled)
                    continue;
                if (!entry.webhook.events.includes(body.eventType) && !entry.webhook.events.includes("*"))
                    continue;
                const did = this.nextId("01950000-0000-7000-8d00");
                const del = {
                    id: did,
                    environmentId: envId,
                    organisationId: orgId,
                    webhookId: entry.webhook.id,
                    eventType: body.eventType,
                    eventId,
                    status: "delivered",
                    attempts: 1,
                    createdAt: this.nowIso(),
                };
                this.deliveriesById.set(did, del);
                deliveries.push(del);
            }
            return json(202, { eventId, matchedCount: deliveries.length, deliveries });
        }
        if (rest.length === 1 && request.method === "PATCH") {
            const entry = this.webhooksByOrg.get(orgId)?.get(rest[0]);
            if (!entry)
                return notFound("webhook not found", request);
            const body = (request.json ?? {});
            if (body.url)
                entry.webhook.url = body.url;
            if (body.events)
                entry.webhook.events = body.events;
            if (body.enabled !== undefined)
                entry.webhook.enabled = body.enabled;
            const signingSecret = body.rotateSecret ? `whsec_rotated_${this.seq + 1}` : undefined;
            if (signingSecret)
                entry.signingSecret = signingSecret;
            entry.webhook.updatedAt = this.nowIso();
            return json(200, { ...entry.webhook, ...(signingSecret ? { signingSecret } : {}) });
        }
        if (rest.length === 1 && request.method === "DELETE") {
            this.webhooksByOrg.get(orgId)?.delete(rest[0]);
            return noContent();
        }
        if (rest.length === 2 && rest[1] === "deliveries" && request.method === "GET") {
            const deliveries = [...this.deliveriesById.values()].filter((d) => d.webhookId === rest[0]);
            return json(200, { deliveries });
        }
        if (rest.length === 3 && rest[0] === "deliveries" && rest[2] === "replay" && request.method === "POST") {
            const del = this.deliveriesById.get(rest[1]);
            if (!del)
                return notFound("delivery not found", request);
            del.attempts += 1;
            return json(200, del);
        }
        return null;
    }
    handleProcessing(request, url) {
        const parts = splitPath(request.path.slice("/api/v1/processing/environments/".length));
        if (parts.length < 3)
            return null;
        if (parts[1] === "pdf") {
            return this.handlePdf(request, url, parts[2]);
        }
        if (parts.length >= 4 && parts[1] === "organisations") {
            return this.handleProcessingOrg(request, parts[2], parts.slice(3));
        }
        return null;
    }
    handlePdf(request, url, action) {
        if (action === "templates" && request.method === "POST") {
            const body = (request.json ?? {});
            let version = 1;
            for (const t of this.pdfTemplates) {
                if (t.templateKey === body.templateKey && t.version >= version)
                    version = t.version + 1;
            }
            const rec = {
                templateKey: body.templateKey,
                version,
                name: body.name,
                htmlTemplate: body.htmlTemplate,
                createdAt: this.nowIso(),
            };
            this.pdfTemplates.push(rec);
            return json(201, rec);
        }
        if (action === "templates" && request.method === "GET") {
            const filter = url.searchParams.get("templateKey");
            const templates = filter ? this.pdfTemplates.filter((t) => t.templateKey === filter) : [...this.pdfTemplates];
            return json(200, { templates });
        }
        if (action === "render" && request.method === "POST") {
            const body = (request.json ?? {});
            const pdfContent = "%PDF-1.4\n%fake-pdf\n%%EOF\n";
            return json(200, {
                templateKey: body.templateKey,
                version: body.version ?? 1,
                filename: body.filename ?? `${body.templateKey}.pdf`,
                contentType: "application/pdf",
                byteSize: pdfContent.length,
                pdfBase64: btoa(pdfContent),
            });
        }
        return null;
    }
    handleProcessingOrg(request, orgId, sub) {
        if (sub.length === 2 && sub[0] === "search" && sub[1] === "documents" && request.method === "PUT") {
            const body = (request.json ?? {});
            if (body.documents?.some((doc) => !Array.isArray(doc.requiredPermissions))) {
                const detail = "every document must set requiredPermissions; use [] to show it to the whole organisation";
                return problem(422, "search_permissions_required", detail, request);
            }
            let map = this.searchDocsByOrg.get(orgId);
            if (!map) {
                map = new Map();
                this.searchDocsByOrg.set(orgId, map);
            }
            for (const doc of body.documents ?? [])
                map.set(doc.docId, doc);
            return json(200, { indexed: (body.documents ?? []).length });
        }
        if (sub.length === 3 && sub[0] === "search" && sub[1] === "documents" && request.method === "DELETE") {
            this.searchDocsByOrg.get(orgId)?.delete(sub[2]);
            return noContent();
        }
        if (sub.length === 2 && sub[0] === "search" && sub[1] === "query" && request.method === "POST") {
            const body = (request.json ?? {});
            const needle = (body.query ?? "").toLowerCase();
            const callerPerms = body.callerPermissions ?? [];
            const hits = [...(this.searchDocsByOrg.get(orgId)?.values() ?? [])]
                .filter((doc) => {
                if (body.entityTypes?.length && !body.entityTypes.includes(doc.entityType))
                    return false;
                if (doc.requiredPermissions.some((p) => !callerPerms.includes(p)))
                    return false;
                return !needle || `${doc.title} ${doc.body}`.toLowerCase().includes(needle);
            })
                .map((doc) => ({
                docId: doc.docId,
                entityType: doc.entityType,
                title: doc.title,
                snippet: doc.body,
                score: 1.0,
                updatedAt: this.nowIso(),
            }));
            return json(200, { hits, total: hits.length });
        }
        if (sub.length === 1 && sub[0] === "imports" && request.method === "POST") {
            const body = (request.json ?? {});
            const id = this.nextId("01950000-0000-7000-8e00");
            const lines = (body.csvContent ?? "").trim().split(/\r?\n/).filter(Boolean);
            const headers = lines.length > 0 ? lines[0].split(",") : [];
            const rows = lines.slice(1).map((line, idx) => {
                const vals = line.split(",");
                const raw = Object.fromEntries(headers.map((h, j) => [h, vals[j] ?? ""]));
                return { rowNumber: idx + 1, raw, mapped: {}, errors: [], valid: true };
            });
            const nowIso = this.nowIso();
            const detail = {
                importId: id,
                filename: body.filename,
                status: "staged",
                headers,
                mapping: body.mapping ?? {},
                schema: body.schema ?? [],
                totalRows: rows.length,
                validRows: rows.length,
                errorRows: 0,
                rows,
                createdAt: nowIso,
                updatedAt: nowIso,
            };
            evaluateImport(detail);
            let map = this.importsByOrg.get(orgId);
            if (!map) {
                map = new Map();
                this.importsByOrg.set(orgId, map);
            }
            map.set(id, detail);
            return json(201, detail);
        }
        if (sub.length === 2 && sub[0] === "imports" && request.method === "GET") {
            const detail = this.importsByOrg.get(orgId)?.get(sub[1]);
            return detail ? json(200, detail) : notFound("import not found", request);
        }
        if (sub.length === 3 && sub[0] === "imports" && sub[2] === "mapping" && request.method === "PUT") {
            const detail = this.importsByOrg.get(orgId)?.get(sub[1]);
            if (!detail)
                return notFound("import not found", request);
            const body = (request.json ?? {});
            detail.mapping = body.mapping ?? {};
            if (body.schema)
                detail.schema = body.schema;
            evaluateImport(detail);
            detail.updatedAt = this.nowIso();
            return json(200, detail);
        }
        if (sub.length === 3 && sub[0] === "imports" && sub[2] === "rows" && request.method === "PATCH") {
            const detail = this.importsByOrg.get(orgId)?.get(sub[1]);
            if (!detail)
                return notFound("import not found", request);
            const body = (request.json ?? {});
            for (const patch of body.rows ?? []) {
                const row = detail.rows.find((r) => r.rowNumber === patch.rowNumber);
                for (const [key, value] of Object.entries(patch.values)) {
                    if (row)
                        row.raw[detail.mapping[key] ?? key] = value;
                }
            }
            evaluateImport(detail);
            detail.updatedAt = this.nowIso();
            return json(200, detail);
        }
        if (sub.length === 3 && sub[0] === "imports" && sub[2] === "commit" && request.method === "POST") {
            const detail = this.importsByOrg.get(orgId)?.get(sub[1]);
            if (!detail)
                return notFound("import not found", request);
            if (detail.status === "committed" || detail.status === "undone") {
                return problem(409, "invalid_import_state", "This import was already committed.", request);
            }
            if (detail.errorRows > 0 && !request.json?.skipInvalid) {
                return problem(422, "import_has_errors", "The import has rows with errors.", request);
            }
            const nowIso = this.nowIso();
            detail.status = "committed";
            detail.committedAt = nowIso;
            return json(200, {
                importId: detail.importId,
                batchId: this.nextId("01950000-0000-7000-8f00"),
                status: "committed",
                committedRows: detail.validRows,
                skippedRows: detail.errorRows,
                committedAt: nowIso,
            });
        }
        if (sub.length === 3 && sub[0] === "imports" && sub[2] === "undo" && request.method === "POST") {
            const detail = this.importsByOrg.get(orgId)?.get(sub[1]);
            if (!detail)
                return notFound("import not found", request);
            if (detail.status !== "committed") {
                return problem(409, "invalid_import_state", "Only a committed import can be undone.", request);
            }
            const nowIso = this.nowIso();
            detail.status = "undone";
            detail.undoneAt = nowIso;
            return json(200, {
                importId: detail.importId,
                status: "undone",
                undoneRows: detail.validRows,
                undoneAt: nowIso,
            });
        }
        if (sub.length === 2 && sub[0] === "exports" && sub[1] === "csv" && request.method === "POST") {
            const body = (request.json ?? {});
            const lines = [body.columns.join(",")];
            for (const row of body.rows ?? []) {
                lines.push(body.columns
                    .map((col) => {
                    const raw = String(row[col] ?? "");
                    const safe = body.neutralizeFormulas && /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
                    return /[,"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
                })
                    .join(","));
            }
            return {
                status: 200,
                headers: { "content-type": "text/csv; charset=utf-8" },
                body: `${lines.join("\n")}\n`,
            };
        }
        return null;
    }
}
/** Maps each row's columns to the schema's fields and checks the required ones, as Custd does. */
function evaluateImport(detail) {
    const mapped = Object.entries(detail.mapping).filter(([, source]) => source !== "");
    const mapping = mapped.length > 0 ? mapped : detail.headers.map((header) => [header, header]);
    const required = (detail.schema ?? []).filter((field) => field.required);
    for (const row of detail.rows) {
        row.mapped = Object.fromEntries(mapping.map(([field, source]) => [field, row.raw[source] ?? ""]));
        row.errors = required
            .filter((field) => String(row.mapped[field.name] ?? "").trim() === "")
            .map((field) => ({ field: field.name, code: "required", message: `${field.name} is required` }));
        row.valid = row.errors.length === 0;
    }
    detail.validRows = detail.rows.filter((row) => row.valid).length;
    detail.errorRows = detail.rows.length - detail.validRows;
}
function resolveCandidateChannels(preferred) {
    const out = [];
    for (const raw of preferred ?? []) {
        const ch = raw.trim();
        if (ch && !out.includes(ch))
            out.push(ch);
    }
    return out.length > 0 ? out : ["in_app", "email", "sms"];
}
function hasExternalChannel(channels) {
    return channels.includes("email") || channels.includes("sms");
}
function channelEnabled(prefs, ch) {
    if (!prefs?.channelPrefs || !(ch in prefs.channelPrefs)) {
        return ch !== "push";
    }
    return prefs.channelPrefs[ch];
}
function externalPrereqFailure(req, ch) {
    if (ch === "email") {
        if (!(req.recipientEmail ?? "").trim())
            return "missing_recipient_email";
        if (!(req.templateKey ?? "").trim() && !(req.body ?? "").trim())
            return "missing_template";
        return "";
    }
    if (ch === "sms") {
        if (!(req.recipientPhone ?? "").trim())
            return "missing_recipient_phone";
        if (!(req.templateKey ?? "").trim() && !(req.body ?? "").trim())
            return "missing_template";
        return "";
    }
    return "unsupported_channel";
}
function parseClockMinutes(raw) {
    const trimmed = (raw ?? "").trim();
    if (!/^\d{2}:\d{2}$/.test(trimmed))
        return null;
    const hour = Number(trimmed.slice(0, 2));
    const minute = Number(trimmed.slice(3, 5));
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59)
        return null;
    return hour * 60 + minute;
}
function localClockMinutes(nowMs, timezone) {
    const tz = (timezone ?? "").trim() || "UTC";
    try {
        const parts = new Intl.DateTimeFormat("en-GB", {
            timeZone: tz,
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).formatToParts(new Date(nowMs));
        const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
        const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
        return hour * 60 + minute;
    }
    catch {
        const d = new Date(nowMs);
        return d.getUTCHours() * 60 + d.getUTCMinutes();
    }
}
function quietHoursWindow(prefs, nowMs) {
    if (!prefs?.quietHoursEnabled) {
        return { active: false, delayedUntilIso: "" };
    }
    const startRaw = (prefs.quietHoursStart ?? "").trim();
    const endRaw = (prefs.quietHoursEnd ?? "").trim();
    if (!startRaw || !endRaw) {
        return { active: true, delayedUntilIso: new Date(nowMs + 8 * 3600 * 1000).toISOString() };
    }
    const startMins = parseClockMinutes(startRaw);
    const endMins = parseClockMinutes(endRaw);
    if (startMins === null || endMins === null || startMins === endMins) {
        return { active: false, delayedUntilIso: "" };
    }
    const nowMins = localClockMinutes(nowMs, prefs.timezone);
    let remainingMins = null;
    if (startMins < endMins) {
        if (nowMins >= startMins && nowMins < endMins)
            remainingMins = endMins - nowMins;
    }
    else if (nowMins >= startMins) {
        remainingMins = 1440 - nowMins + endMins;
    }
    else if (nowMins < endMins) {
        remainingMins = endMins - nowMins;
    }
    if (remainingMins === null) {
        return { active: false, delayedUntilIso: "" };
    }
    return { active: true, delayedUntilIso: new Date(nowMs + remainingMins * 60 * 1000).toISOString() };
}
function builtInRoleRank(role) {
    switch ((role ?? "").trim().toLowerCase()) {
        case "viewer":
            return 1;
        case "member":
            return 2;
        case "administrator":
            return 3;
        default:
            return 0;
    }
}
function collectRoles(role, roles) {
    const out = [];
    const primary = (role ?? "").trim().toLowerCase();
    if (primary)
        out.push(primary);
    for (const item of roles ?? []) {
        const clean = item.trim().toLowerCase();
        if (clean && !out.includes(clean))
            out.push(clean);
    }
    return out;
}
function collectRequestedRoles(role, roles) {
    const collected = collectRoles(role, roles);
    return collected.length > 0 ? collected : ["member"];
}
function highestBuiltInRoleRank(role, roles) {
    let best = 0;
    for (const item of collectRoles(role, roles)) {
        const rank = builtInRoleRank(item);
        if (rank > best)
            best = rank;
    }
    return best;
}
function isAdministrator(member) {
    return collectRoles(member.role, member.roles).includes("administrator");
}
function canManageTeam(member) {
    if (isAdministrator(member))
        return true;
    const perms = member.permissions ?? [];
    return perms.includes("team.manage") || perms.includes("*");
}
function exceedsActorRank(actor, targetRoles) {
    const actorRank = highestBuiltInRoleRank(actor.role, actor.roles);
    return targetRoles.some((role) => {
        const rank = builtInRoleRank(role);
        return rank > 0 && rank > actorRank;
    });
}
