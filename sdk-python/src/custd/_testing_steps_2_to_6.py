"""In-memory Steps 2–6 route handlers for :class:`FakeCustd`."""

from __future__ import annotations

import base64
import csv
import io
import json
import re
import urllib.parse
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .constants import (
    DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE,
    DURABLE_JOB_NOT_CANCELLABLE_CODE,
    DURABLE_JOB_NOT_RETRYABLE_CODE,
    SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE,
)
from .transport import TransportResult


def _iso_utc(dt: datetime) -> str:
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _json_response(status: int, body: dict[str, Any]) -> TransportResult:
    return {"status": status, "body": json.dumps(body), "headers": {"content-type": "application/json"}}


def _problem(status: int, code: str, detail: str) -> TransportResult:
    return {
        "status": status,
        "body": json.dumps({"status": status, "code": code, "title": code, "detail": detail}),
        "headers": {"content-type": "application/problem+json"},
    }


def _invalid(detail: str) -> TransportResult:
    """Answer a job or webhook request Custd's notification service cannot accept."""
    return _json_response(422, {"success": False, "detail": detail})


def _has_nul(value: Any) -> bool:
    """Report whether a string, or any string or object key inside a JSON value, holds a NUL."""
    if isinstance(value, str):
        return "\0" in value
    if isinstance(value, dict):
        return any(_has_nul(key) or _has_nul(item) for key, item in value.items())
    return isinstance(value, list) and any(map(_has_nul, value))


def _job_conflict(code: str, detail: str) -> TransportResult:
    """Answer a refused durable job call as Custd's notification service does."""
    return _json_response(409, {"success": False, "code": code, "detail": detail})


_BUILT_IN_ROLE_RANK: dict[str, int] = {
    "viewer": 1,
    "member": 2,
    "administrator": 3,
}


def _built_in_role_rank(role: Any) -> int:
    return _BUILT_IN_ROLE_RANK.get(str(role or "").strip().lower(), 0)


def _member_roles(record: dict[str, Any]) -> list[str]:
    out: list[str] = []
    primary = str(record.get("role") or "").strip().lower()
    if primary:
        out.append(primary)
    raw_roles = record.get("roles")
    if isinstance(raw_roles, list):
        for role in raw_roles:
            clean = str(role or "").strip().lower()
            if clean and clean not in out:
                out.append(clean)
    return out


def _requested_roles(body: dict[str, Any]) -> list[str]:
    roles = _member_roles(body)
    return roles if roles else ["member"]


def _highest_built_in_rank(roles: list[str]) -> int:
    return max((_built_in_role_rank(role) for role in roles), default=0)


def _exceeds_built_in_rank(roles: list[str], actor_rank: int) -> bool:
    return any(_built_in_role_rank(role) > actor_rank for role in roles)


def _is_administrator(actor: dict[str, Any]) -> bool:
    return "administrator" in _member_roles(actor)


def _can_manage_team(actor: dict[str, Any]) -> bool:
    if _is_administrator(actor):
        return True
    raw_perms = actor.get("permissions")
    if not isinstance(raw_perms, list):
        return False
    perms = {str(perm or "").strip() for perm in raw_perms}
    return "team.manage" in perms or "*" in perms


def _first_query(query: dict[str, list[str]], key: str) -> str:
    vals = query.get(key)
    return vals[0] if vals else ""


class FakeSteps2To6Router:
    """In-memory state and HTTP handlers for Steps 2–6 routes."""

    def __init__(self, audit_events: list[dict[str, Any]], clock: Callable[[], datetime]) -> None:
        self._audit_events = audit_events
        self._seq = 0
        self.clock = clock
        self.members_by_org: dict[str, dict[str, dict[str, Any]]] = {}
        self.invites_by_org: dict[str, dict[str, dict[str, Any]]] = {}
        self.api_keys_by_org: dict[str, dict[str, dict[str, Any]]] = {}
        self.api_key_by_raw: dict[str, dict[str, Any]] = {}
        self.plans: dict[str, dict[str, Any]] = {}
        self.org_plans: dict[str, dict[str, Any]] = {}
        self.flags: dict[str, dict[str, Any]] = {}
        self.inbox_by_sub: dict[str, list[dict[str, Any]]] = {}
        self.prefs_by_sub: dict[str, dict[str, Any]] = {}
        self.webhooks_by_org: dict[str, dict[str, dict[str, Any]]] = {}
        self.deliveries_by_id: dict[str, dict[str, Any]] = {}
        self.jobs: dict[str, dict[str, Any]] = {}
        self.search_docs_by_org: dict[str, dict[str, dict[str, Any]]] = {}
        self.imports_by_org: dict[str, dict[str, dict[str, Any]]] = {}
        self.pdf_templates: list[dict[str, Any]] = []
        self.job_signing_secret = "jobsec_fake"
        self.previous_job_signing_secret: str | None = None
        self.previous_job_signing_secret_expires_at: datetime | None = None

    def _next_id(self, prefix: str) -> str:
        self._seq += 1
        return f"{prefix}-{self._seq:012d}"

    def add_org_member(self, org_id: str, member: dict[str, Any]) -> None:
        entry = dict(member)
        entry.setdefault("joinedAt", _iso_utc(self.clock()))
        entry.setdefault("roles", [entry.get("role", "member")])
        entry.setdefault("permissions", [])
        entry.setdefault("emailVerified", False)
        self.members_by_org.setdefault(org_id, {})[str(entry["membershipId"])] = entry

    def handle(
        self,
        method: str,
        path: str,
        query: dict[str, list[str]],
        payload: dict[str, Any] | bytes | None,
        _headers: dict[str, str],
    ) -> TransportResult | None:
        body = payload if isinstance(payload, dict) else {}
        for fn in (self._handle_admin, self._handle_notifications, self._handle_processing):
            res = fn(method, path, query, body)
            if res is not None:
                return res
        return None

    def _handle_admin(
        self, method: str, path: str, query: dict[str, list[str]], body: dict[str, Any]
    ) -> TransportResult | None:
        now_iso = _iso_utc(self.clock())
        if m := re.fullmatch(r"/api/v1/admin/environments/([^/]+)/api-keys/verify", path):
            if method == "POST":
                raw = str(body.get("key") or "")
                entry = self.api_key_by_raw.get(raw)
                if entry is None:
                    return _json_response(200, {"valid": False, "reason": "not_found"})
                if entry["revoked"]:
                    return _json_response(200, {"valid": False, "reason": "revoked"})
                s = entry["summary"]
                return _json_response(
                    200,
                    {
                        "valid": True,
                        "reason": "ok",
                        "keyId": s["id"],
                        "environmentId": s["environmentId"],
                        "organisationId": s["organisationId"],
                        "name": s["name"],
                        "scopes": s["scopes"],
                    },
                )
        if m := re.fullmatch(r"/api/v1/admin/environments/([^/]+)/plans", path):
            env_id = urllib.parse.unquote(m.group(1))
            if method == "GET":
                return _json_response(200, {"environmentId": env_id, "plans": list(self.plans.values())})
        if m := re.fullmatch(r"/api/v1/admin/environments/([^/]+)/plans/([^/]+)", path):
            env_id, plan_key = urllib.parse.unquote(m.group(1)), urllib.parse.unquote(m.group(2))
            if method == "PUT":
                plan = {
                    "id": self._next_id("01950000-0000-7000-8700"),
                    "environmentId": env_id,
                    "planKey": plan_key,
                    "name": str(body.get("name") or plan_key),
                    "features": list(body.get("features") or []),
                    "limits": dict(body.get("limits") or {}),
                    "trialDays": int(body.get("trialDays") or 0),
                    "monthlyPriceCents": int(body.get("monthlyPriceCents") or 0),
                    "currency": str(body.get("currency") or "USD"),
                    "gracePeriodDays": int(body.get("gracePeriodDays") or 7),
                    "failedPaymentAction": str(body.get("failedPaymentAction") or "read_only"),
                    "createdAt": now_iso,
                    "updatedAt": now_iso,
                }
                self.plans[plan_key] = plan
                return _json_response(200, plan)
            if method == "DELETE":
                if any(sub["planKey"] == plan_key for sub in self.org_plans.values()):
                    return _problem(409, "plan_in_use", "an organisation is on this plan")
                self.plans.pop(plan_key, None)
                return {"status": 204, "body": "", "headers": {}}
        if m := re.fullmatch(r"/api/v1/admin/environments/([^/]+)/feature-flags", path):
            env_id = urllib.parse.unquote(m.group(1))
            if method == "GET":
                return _json_response(200, {"environmentId": env_id, "flags": list(self.flags.values())})
        if m := re.fullmatch(r"/api/v1/admin/environments/([^/]+)/feature-flags/([^/]+)", path):
            env_id, flag_key = urllib.parse.unquote(m.group(1)), urllib.parse.unquote(m.group(2))
            if method == "PUT":
                fl = {
                    "id": self._next_id("01950000-0000-7000-8800"),
                    "environmentId": env_id,
                    "flagKey": flag_key,
                    "description": str(body.get("description") or ""),
                    "defaultEnabled": bool(body.get("defaultEnabled", False)),
                    "orgOverrides": dict(body.get("orgOverrides") or {}),
                    "rolloutPercent": int(body.get("rolloutPercent") or 0),
                    "createdAt": now_iso,
                    "updatedAt": now_iso,
                }
                self.flags[flag_key] = fl
                return _json_response(200, fl)
            if method == "DELETE":
                self.flags.pop(flag_key, None)
                return {"status": 204, "body": "", "headers": {}}
        if m := re.fullmatch(r"/api/v1/admin/environments/([^/]+)/principals/([^/]+)/organisations", path):
            env_id, sub = urllib.parse.unquote(m.group(1)), urllib.parse.unquote(m.group(2))
            if method == "GET":
                orgs = [
                    {
                        "organisationId": oid,
                        "slug": oid,
                        "name": oid,
                        "role": mem["role"],
                        "roles": mem["roles"],
                        "permissions": mem["permissions"],
                    }
                    for oid, members in self.members_by_org.items()
                    for mem in members.values()
                    if mem["subject"] == sub
                ]
                return _json_response(200, {"environmentId": env_id, "subject": sub, "organisations": orgs})
        if m := re.fullmatch(r"/api/v1/admin/environments/([^/]+)/organisations/([^/]+)/(.*)", path):
            env_id = urllib.parse.unquote(m.group(1))
            org_id = urllib.parse.unquote(m.group(2))
            rest = m.group(3)
            return self._handle_admin_org(method, env_id, org_id, rest, query, body, now_iso)
        return None

    def _refused_actor(
        self, method: str, org_id: str, rest: str, query: dict[str, list[str]], body: dict[str, Any]
    ) -> str | None:
        """Why Custd would refuse who is acting, or None.

        Team writes require an active organisation member who can manage the team and stays within their
        built-in role rank. API key writes require a named actor and stay within a seeded member's permissions.
        """
        area = rest.split("/")[0]
        if method == "GET" or area not in ("members", "invitations", "api-keys"):
            return None
        subject = str(body.get("actorSubject") or _first_query(query, "actorSubject") or "").strip()
        if not subject:
            return "actorSubject is required"
        members = self.members_by_org.get(org_id, {}).values()
        actor = next((member for member in members if member["subject"] == subject), None)
        if area == "api-keys":
            if actor is None or _is_administrator(actor) or "*" in actor["permissions"]:
                return None
            exceeds = set(body.get("scopes") or []) - set(actor["permissions"])
            return "a key cannot do more than the person creating it" if exceeds else None
        return self._refused_team_write(method, org_id, rest, body, actor)

    def _refused_team_write(
        self, method: str, org_id: str, rest: str, body: dict[str, Any], actor: dict[str, Any] | None
    ) -> str | None:
        if actor is None:
            return "actor is not an active member of this organisation"
        if not _can_manage_team(actor):
            return "actor is not permitted to manage organisation team"
        if _is_administrator(actor):
            return None
        actor_rank = _highest_built_in_rank(_member_roles(actor))
        if rest == "invitations" and method == "POST":
            if _exceeds_built_in_rank(_requested_roles(body), actor_rank):
                return "cannot grant a role above actor authority"
            return None
        if (m := re.fullmatch(r"invitations/([^/]+)", rest)) and method == "DELETE":
            inv = self.invites_by_org.get(org_id, {}).get(urllib.parse.unquote(m.group(1)))
            if inv is not None and _exceeds_built_in_rank(_member_roles(inv), actor_rank):
                return "cannot act on an invitation above actor authority"
            return None
        if (m := re.fullmatch(r"members/([^/]+)/roles", rest)) and method == "PUT":
            mem = self.members_by_org.get(org_id, {}).get(urllib.parse.unquote(m.group(1)))
            if mem is not None and _exceeds_built_in_rank(_member_roles(mem), actor_rank):
                return "cannot act on a member above actor authority"
            if _exceeds_built_in_rank(_requested_roles(body), actor_rank):
                return "cannot grant a role above actor authority"
            return None
        if (m := re.fullmatch(r"members/([^/]+)", rest)) and method == "DELETE":
            mem = self.members_by_org.get(org_id, {}).get(urllib.parse.unquote(m.group(1)))
            if mem is not None and _exceeds_built_in_rank(_member_roles(mem), actor_rank):
                return "cannot act on a member above actor authority"
            return None
        return None

    def _handle_admin_org(
        self,
        method: str,
        env_id: str,
        org_id: str,
        rest: str,
        query: dict[str, list[str]],
        body: dict[str, Any],
        now_iso: str,
    ) -> TransportResult | None:
        if refusal := self._refused_actor(method, org_id, rest, query, body):
            return _problem(403, "privilege_escalation_refused", refusal)
        if rest == "members" and method == "GET":
            return _json_response(
                200,
                {
                    "environmentId": env_id,
                    "organisationId": org_id,
                    "members": list(self.members_by_org.get(org_id, {}).values()),
                    "invitations": list(self.invites_by_org.get(org_id, {}).values()),
                },
            )
        if (m := re.fullmatch(r"members/([^/]+)", rest)) and method == "DELETE":
            self.members_by_org.get(org_id, {}).pop(urllib.parse.unquote(m.group(1)), None)
            return {"status": 204, "body": "", "headers": {}}
        if (m := re.fullmatch(r"members/([^/]+)/roles", rest)) and method == "PUT":
            mem_id = urllib.parse.unquote(m.group(1))
            roles = list(body.get("roles") or ([body["role"]] if body.get("role") else []))
            role = str(body.get("role") or (roles[0] if roles else "member"))
            if mem := self.members_by_org.get(org_id, {}).get(mem_id):
                mem["role"], mem["roles"] = role, roles
            return _json_response(
                200, {"membershipId": mem_id, "organisationId": org_id, "role": role, "roles": roles, "permissions": []}
            )
        if rest == "invitations" and method == "POST":
            inv_id = self._next_id("01950000-0000-7000-8500")
            exp = _iso_utc(self.clock() + timedelta(hours=72))
            roles = list(body.get("roles") or ([body["role"]] if body.get("role") else ["member"]))
            role = str(body.get("role") or (roles[0] if roles else "member"))
            inv = {
                "invitationId": inv_id,
                "email": str(body.get("email") or ""),
                "role": role,
                "roles": roles,
                "state": "pending",
                "expiresAt": exp,
                "createdAt": now_iso,
            }
            self.invites_by_org.setdefault(org_id, {})[inv_id] = inv
            return _json_response(
                201, {"invitation": inv, "inviteToken": f"fake-invite-token-{inv_id}", "expiresAt": exp}
            )
        if (m := re.fullmatch(r"invitations/([^/]+)", rest)) and method == "DELETE":
            self.invites_by_org.get(org_id, {}).pop(urllib.parse.unquote(m.group(1)), None)
            return {"status": 204, "body": "", "headers": {}}
        if rest == "api-keys" and method == "POST":
            kid = self._next_id("01950000-0000-7000-8600")
            raw = f"ck_test_{self._seq:016d}"
            summary = {
                "id": kid,
                "environmentId": env_id,
                "organisationId": org_id,
                "name": str(body.get("name") or ""),
                "keyPrefix": raw[:12],
                "scopes": list(body.get("scopes") or []),
                "createdBy": str(body.get("actorSubject") or ""),
                "createdAt": now_iso,
            }
            entry = {"summary": summary, "rawKey": raw, "revoked": False}
            self.api_keys_by_org.setdefault(org_id, {})[kid] = entry
            self.api_key_by_raw[raw] = entry
            return _json_response(201, {"key": summary, "rawKey": raw})
        if rest == "api-keys" and method == "GET":
            keys = [e["summary"] for e in self.api_keys_by_org.get(org_id, {}).values()]
            return _json_response(200, {"environmentId": env_id, "organisationId": org_id, "keys": keys})
        if (m := re.fullmatch(r"api-keys/([^/]+)", rest)) and method == "DELETE":
            if revoked_entry := self.api_keys_by_org.get(org_id, {}).get(urllib.parse.unquote(m.group(1))):
                revoked_entry["revoked"] = True
                revoked_entry["summary"]["revokedAt"] = now_iso
            return {"status": 204, "body": "", "headers": {}}
        if rest == "audit-events" and method == "GET":
            action_filter = _first_query(query, "action")
            events = [
                {
                    "eventId": str(e.get("eventId") or ""),
                    "action": str(e.get("action") or ""),
                    "resourceType": str(e.get("resourceType") or ""),
                    "outcome": str(e.get("outcome") or "success"),
                    "createdAt": now_iso,
                }
                for e in self._audit_events
                if not action_filter or e.get("action") == action_filter
            ]
            return _json_response(200, {"environmentId": env_id, "organisationId": org_id, "events": events})
        if rest == "plan" and method == "GET":
            sub = self.org_plans.get(org_id) or {
                "id": self._next_id("01950000-0000-7000-8750"),
                "environmentId": env_id,
                "organisationId": org_id,
                "planKey": "free",
                "status": "active",
                "createdAt": now_iso,
                "updatedAt": now_iso,
            }
            res: dict[str, Any] = {"subscription": sub}
            if sub["planKey"] in self.plans:
                res["plan"] = self.plans[sub["planKey"]]
            return _json_response(200, res)
        if rest == "plan" and method == "PUT":
            sub = {
                "id": self._next_id("01950000-0000-7000-8750"),
                "environmentId": env_id,
                "organisationId": org_id,
                "planKey": str(body.get("planKey") or "free"),
                "status": str(body.get("status") or "active"),
                "createdAt": now_iso,
                "updatedAt": now_iso,
            }
            self.org_plans[org_id] = sub
            res = {"subscription": sub}
            if sub["planKey"] in self.plans:
                res["plan"] = self.plans[sub["planKey"]]
            return _json_response(200, res)
        if rest == "entitlements/check" and method == "POST":
            sub_rec = self.org_plans.get(org_id)
            plan_key = str(sub_rec["planKey"]) if sub_rec else "free"
            status = str(sub_rec["status"]) if sub_rec else "active"
            plan = self.plans.get(plan_key)
            allowed, reason = True, "allowed"
            resp: dict[str, Any] = {
                "allowed": True,
                "reason": "allowed",
                "planKey": plan_key,
                "status": status,
                "cacheTtlSeconds": 60,
            }
            if body.get("feature") and plan and body["feature"] not in plan["features"]:
                allowed, reason = False, "feature_not_in_plan"
            if body.get("limitKey") and plan and body["limitKey"] in plan["limits"]:
                lim = int(plan["limits"][body["limitKey"]])
                usage = int(body.get("currentUsage") or 0)
                resp["limit"], resp["remaining"] = lim, max(0, lim - usage)
                if usage >= lim:
                    allowed, reason = False, "limit_exceeded"
            resp["allowed"], resp["reason"] = allowed, reason
            return _json_response(200, resp)
        if rest == "feature-flags" and method == "GET":
            evaluated = []
            for fl in self.flags.values():
                overrides = fl["orgOverrides"]
                if org_id in overrides:
                    evaluated.append(
                        {
                            "flagKey": fl["flagKey"],
                            "enabled": bool(overrides[org_id]),
                            "source": "org_override",
                            "description": fl["description"],
                        }
                    )
                else:
                    evaluated.append(
                        {
                            "flagKey": fl["flagKey"],
                            "enabled": bool(fl["defaultEnabled"]),
                            "source": "default",
                            "description": fl["description"],
                        }
                    )
            return _json_response(200, {"environmentId": env_id, "organisationId": org_id, "flags": evaluated})
        return None

    def _handle_notifications(
        self, method: str, path: str, query: dict[str, list[str]], body: dict[str, Any]
    ) -> TransportResult | None:
        now_iso = _iso_utc(self.clock())
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/notify", path):
            if method == "POST":
                env_id = urllib.parse.unquote(m.group(1))
                return _json_response(200, self._route_notify(env_id, body))
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/inbox/([^/]+)", path):
            if method == "GET":
                sub = urllib.parse.unquote(m.group(2))
                items = self.inbox_by_sub.get(sub, [])
                unread = sum(1 for i in items if not i.get("readAt"))
                if _first_query(query, "unreadOnly") == "true":
                    items = [i for i in items if not i.get("readAt")]
                return _json_response(200, {"items": items, "unreadCount": unread})
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/inbox/([^/]+)/read-all", path):
            if method == "POST":
                sub = urllib.parse.unquote(m.group(2))
                count = 0
                for it in self.inbox_by_sub.get(sub, []):
                    if not it.get("readAt"):
                        it["readAt"] = now_iso
                        count += 1
                return _json_response(200, {"updatedCount": count, "readAt": now_iso})
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/inbox/([^/]+)/([^/]+)/read", path):
            if method == "POST":
                sub, nid = urllib.parse.unquote(m.group(2)), urllib.parse.unquote(m.group(3))
                for it in self.inbox_by_sub.get(sub, []):
                    if it["id"] == nid:
                        it["readAt"] = now_iso
                return _json_response(200, {"notificationId": nid, "readAt": now_iso})
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/preferences/([^/]+)", path):
            env_id, sub = urllib.parse.unquote(m.group(1)), urllib.parse.unquote(m.group(2))
            if method == "GET":
                prefs = self.prefs_by_sub.get(sub) or {
                    "environmentId": env_id,
                    "recipientSubject": sub,
                    "quietHoursEnabled": False,
                    "timezone": "UTC",
                    "locale": "en",
                    "channelPrefs": {},
                    "updatedAt": now_iso,
                }
                return _json_response(200, prefs)
            if method == "PUT":
                prefs = {
                    "environmentId": env_id,
                    "recipientSubject": sub,
                    "quietHoursEnabled": bool(body.get("quietHoursEnabled", False)),
                    "timezone": str(body.get("timezone") or "UTC"),
                    "locale": str(body.get("locale") or "en"),
                    "channelPrefs": dict(body.get("channelPrefs") or {}),
                    "updatedAt": now_iso,
                }
                if body.get("quietHoursStart"):
                    prefs["quietHoursStart"] = str(body["quietHoursStart"])
                if body.get("quietHoursEnd"):
                    prefs["quietHoursEnd"] = str(body["quietHoursEnd"])
                self.prefs_by_sub[sub] = prefs
                return _json_response(200, prefs)
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/jobs", path):
            env_id = urllib.parse.unquote(m.group(1))
            if method == "POST":
                return self._enqueue_job(env_id, body, now_iso)
            if method == "GET":
                return _json_response(200, {"jobs": list(self.jobs.values())})
        if m := re.fullmatch(r"/v1/notifications/environments/[^/]+/jobs/signing-secret(/rotate)?", path):
            if method == ("POST" if m.group(1) else "GET"):
                return self._rotate_job_signing_secret(body) if m.group(1) else self._job_signing_secret_response()
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/jobs/([^/]+)", path):
            if method == "GET":
                job_opt = self.jobs.get(urllib.parse.unquote(m.group(2)))
                return _json_response(200, job_opt) if job_opt else _problem(404, "not_found", "job not found")
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/jobs/([^/]+)/(cancel|retry)", path):
            if method == "POST":
                jid, action = urllib.parse.unquote(m.group(2)), m.group(3)
                job_opt = self.jobs.get(jid)
                if not job_opt:
                    return _problem(404, "not_found", "job not found")
                return self._cancel_job(job_opt, now_iso) if action == "cancel" else self._retry_job(job_opt, now_iso)
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/organisations/([^/]+)/webhooks(?:/(.*))?", path):
            env_id, org_id, rest = urllib.parse.unquote(m.group(1)), urllib.parse.unquote(m.group(2)), m.group(3) or ""
            return self._handle_webhooks(method, env_id, org_id, rest, body, now_iso)
        return None

    def set_job_status(self, job_id: str, status: str) -> None:
        self.jobs[job_id].update(status=status, updatedAt=_iso_utc(self.clock()))

    def _enqueue_job(self, env_id: str, body: dict[str, Any], now_iso: str) -> TransportResult:
        if _has_nul(body.get("idempotencyKey")) or _has_nul(body.get("payload")):
            return _invalid("invalid durable job request: idempotencyKey and payload must not contain a NUL character")
        job: dict[str, Any] = {
            "environmentId": env_id,
            "jobKey": str(body.get("jobKey") or "").strip(),
            "targetUrl": str(body.get("targetUrl") or "").strip(),
            "status": "queued",
            "attempts": 0,
            "maxAttempts": int(body.get("maxAttempts") or 5),
            "runAfter": str(body.get("runAfter") or now_iso),
            "createdAt": now_iso,
            "updatedAt": now_iso,
        }
        for field in ("organisationId", "idempotencyKey"):
            if text := str(body.get(field) or "").strip():
                job[field] = text
        if payload := body.get("payload"):
            job["payload"] = payload
        if key := job.get("idempotencyKey"):
            for existing in self.jobs.values():
                if existing["environmentId"] == env_id and existing.get("idempotencyKey") == key:
                    fields = ("jobKey", "targetUrl", "organisationId", "payload")
                    if any(existing.get(field) != job.get(field) for field in fields):
                        return _job_conflict(
                            DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE, "durable job idempotency key conflict"
                        )
                    return _json_response(200, existing)
        job["id"] = self._next_id("01950000-0000-7000-8a00")
        self.jobs[job["id"]] = job
        return _json_response(201, job)

    def _cancel_job(self, job: dict[str, Any], now_iso: str) -> TransportResult:
        status = job["status"]
        if status not in ("queued", "needs_attention", "cancelled"):
            return _job_conflict(
                DURABLE_JOB_NOT_CANCELLABLE_CODE,
                f'durable job state conflict: job in status "{status}" cannot be cancelled',
            )
        if status != "cancelled":
            job.update(status="cancelled", updatedAt=now_iso)
        return _json_response(200, job)

    def _retry_job(self, job: dict[str, Any], now_iso: str) -> TransportResult:
        if job["status"] != "needs_attention":
            return _job_conflict(
                DURABLE_JOB_NOT_RETRYABLE_CODE, "durable job state conflict: only needs_attention jobs can be retried"
            )
        job.update(status="queued", attempts=0, runAfter=now_iso, updatedAt=now_iso)
        return _json_response(200, job)

    def _in_job_secret_grace(self) -> bool:
        expires_at = self.previous_job_signing_secret_expires_at
        return expires_at is not None and expires_at > self.clock()

    def _rotate_job_signing_secret(self, body: dict[str, Any]) -> TransportResult:
        revoke = bool(body.get("revokePrevious"))
        if self._in_job_secret_grace() and not revoke and not body.get("force"):
            return _job_conflict(
                SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE,
                "signing_secret_rotation_in_progress: previous secret grace window is active; "
                "pass force=true to overwrite or revokePrevious=true to revoke",
            )
        self.previous_job_signing_secret = None if revoke else self.job_signing_secret
        self.previous_job_signing_secret_expires_at = None if revoke else self.clock() + timedelta(hours=24)
        self.job_signing_secret = f"jobsec_{self._next_id('rotated')}"
        return self._job_signing_secret_response()

    def _job_signing_secret_response(self) -> TransportResult:
        payload = {"signingSecret": self.job_signing_secret}
        expires_at = self.previous_job_signing_secret_expires_at
        if self.previous_job_signing_secret and expires_at is not None and self._in_job_secret_grace():
            payload["previousSigningSecret"] = self.previous_job_signing_secret
            payload["previousSigningSecretExpiresAt"] = _iso_utc(expires_at)
        return _json_response(200, payload)

    def _handle_webhooks(
        self, method: str, env_id: str, org_id: str, rest: str, body: dict[str, Any], now_iso: str
    ) -> TransportResult | None:
        if rest == "" and method == "POST":
            wid = self._next_id("01950000-0000-7000-8b00")
            secret = f"whsec_fake_{self._seq:012d}"
            wh = {
                "id": wid,
                "environmentId": env_id,
                "organisationId": org_id,
                "url": str(body.get("url") or ""),
                "events": list(body.get("events") or []),
                "enabled": bool(body.get("enabled", True)),
                "createdAt": now_iso,
                "updatedAt": now_iso,
            }
            self.webhooks_by_org.setdefault(org_id, {})[wid] = {"webhook": wh, "signingSecret": secret}
            return _json_response(201, {**wh, "signingSecret": secret})
        if rest == "" and method == "GET":
            return _json_response(
                200, {"webhooks": [e["webhook"] for e in self.webhooks_by_org.get(org_id, {}).values()]}
            )
        if rest == "emit" and method == "POST":
            if _has_nul(body.get("eventId")):
                return _invalid("invalid customer webhook request: eventId must not contain a NUL character")
            if _has_nul(body.get("payload")):
                return _invalid("invalid customer webhook request: payload must not contain a NUL character")
            ev_id = str(body.get("eventId") or self._next_id("01950000-0000-7000-8c00"))
            ev_type = str(body.get("eventType") or "")
            dels = []
            for entry in self.webhooks_by_org.get(org_id, {}).values():
                wh = entry["webhook"]
                if not wh["enabled"] or (ev_type not in wh["events"] and "*" not in wh["events"]):
                    continue
                did = self._next_id("01950000-0000-7000-8d00")
                d = {
                    "id": did,
                    "environmentId": env_id,
                    "organisationId": org_id,
                    "webhookId": wh["id"],
                    "eventType": ev_type,
                    "eventId": ev_id,
                    "status": "delivered",
                    "attempts": 1,
                    "createdAt": now_iso,
                }
                self.deliveries_by_id[did] = d
                dels.append(d)
            return _json_response(202, {"eventId": ev_id, "matchedCount": len(dels), "deliveries": dels})
        if (m := re.fullmatch(r"deliveries/([^/]+)/replay", rest)) and method == "POST":
            did = urllib.parse.unquote(m.group(1))
            d_opt = self.deliveries_by_id.get(did)
            if not d_opt:
                return _problem(404, "not_found", "delivery not found")
            d_opt["attempts"] = int(d_opt["attempts"]) + 1
            return _json_response(200, d_opt)
        if (m := re.fullmatch(r"([^/]+)/deliveries", rest)) and method == "GET":
            wid = urllib.parse.unquote(m.group(1))
            return _json_response(
                200, {"deliveries": [d for d in self.deliveries_by_id.values() if d["webhookId"] == wid]}
            )
        if m := re.fullmatch(r"([^/]+)", rest):
            wid = urllib.parse.unquote(m.group(1))
            if method == "PATCH":
                entry_opt = self.webhooks_by_org.get(org_id, {}).get(wid)
                if not entry_opt:
                    return _problem(404, "not_found", "webhook not found")
                wh = entry_opt["webhook"]
                if body.get("url"):
                    wh["url"] = str(body["url"])
                if "events" in body:
                    wh["events"] = list(body["events"] or [])
                if "enabled" in body:
                    wh["enabled"] = bool(body["enabled"])
                wh["updatedAt"] = now_iso
                out = dict(wh)
                if body.get("rotateSecret"):
                    out["signingSecret"] = f"whsec_rotated_{self._seq + 1}"
                    entry_opt["signingSecret"] = out["signingSecret"]
                return _json_response(200, out)
            if method == "DELETE":
                self.webhooks_by_org.get(org_id, {}).pop(wid, None)
                return {"status": 204, "body": "", "headers": {}}
        return None

    def _handle_processing(
        self, method: str, path: str, query: dict[str, list[str]], body: dict[str, Any]
    ) -> TransportResult | None:
        now_iso = _iso_utc(self.clock())
        if re.fullmatch(r"/api/v1/processing/environments/([^/]+)/pdf/templates", path):
            if method == "POST":
                key = str(body.get("templateKey") or "")
                ver = max((int(t["version"]) for t in self.pdf_templates if t["templateKey"] == key), default=0) + 1
                rec = {
                    "templateKey": key,
                    "version": ver,
                    "name": str(body.get("name") or key),
                    "htmlTemplate": str(body.get("htmlTemplate") or ""),
                    "createdAt": now_iso,
                }
                self.pdf_templates.append(rec)
                return _json_response(201, rec)
            if method == "GET":
                flt = _first_query(query, "templateKey")
                tpls = [t for t in self.pdf_templates if not flt or t["templateKey"] == flt]
                return _json_response(200, {"templates": tpls})
        if re.fullmatch(r"/api/v1/processing/environments/([^/]+)/pdf/render", path) and method == "POST":
            pdf_bytes = b"%PDF-1.4\n%fake-pdf\n%%EOF\n"
            tkey = str(body.get("templateKey") or "doc")
            return _json_response(
                200,
                {
                    "templateKey": tkey,
                    "version": int(body.get("version") or 1),
                    "filename": str(body.get("filename") or f"{tkey}.pdf"),
                    "contentType": "application/pdf",
                    "byteSize": len(pdf_bytes),
                    "pdfBase64": base64.b64encode(pdf_bytes).decode("ascii"),
                },
            )
        if m := re.fullmatch(r"/api/v1/processing/environments/([^/]+)/organisations/([^/]+)/(.*)", path):
            org_id, rest = urllib.parse.unquote(m.group(2)), m.group(3)
            if rest == "search/documents" and method == "PUT":
                docs = list(body.get("documents") or [])
                if any(d.get("requiredPermissions") is None for d in docs):
                    return _problem(
                        422,
                        "search_permissions_required",
                        "every document must set requiredPermissions; use [] to show it to the whole organisation",
                    )
                store = self.search_docs_by_org.setdefault(org_id, {})
                for d in docs:
                    store[str(d["docId"])] = dict(d)
                return _json_response(200, {"indexed": len(docs)})
            if (dm := re.fullmatch(r"search/documents/([^/]+)", rest)) and method == "DELETE":
                self.search_docs_by_org.get(org_id, {}).pop(urllib.parse.unquote(dm.group(1)), None)
                return {"status": 204, "body": "", "headers": {}}
            if rest == "search/query" and method == "POST":
                needle = str(body.get("query") or "").lower()
                caller = set(body.get("callerPermissions") or [])
                etypes = set(body.get("entityTypes") or [])
                hits = []
                for d in self.search_docs_by_org.get(org_id, {}).values():
                    if etypes and d["entityType"] not in etypes:
                        continue
                    if not set(d.get("requiredPermissions") or []).issubset(caller):
                        continue
                    if needle and needle not in f"{d['title']} {d['body']}".lower():
                        continue
                    hits.append(
                        {
                            "docId": d["docId"],
                            "entityType": d["entityType"],
                            "title": d["title"],
                            "snippet": d["body"],
                            "score": 1.0,
                            "updatedAt": now_iso,
                        }
                    )
                return _json_response(200, {"hits": hits, "total": len(hits)})
            if rest == "imports" and method == "POST":
                imp_id = self._next_id("01950000-0000-7000-8e00")
                reader = list(csv.reader(io.StringIO(str(body.get("csvContent") or ""))))
                headers = reader[0] if reader else []
                rows = []
                for i, rec_row in enumerate(reader[1:], start=1):
                    raw = {h: (rec_row[j] if j < len(rec_row) else "") for j, h in enumerate(headers)}
                    rows.append({"rowNumber": i, "raw": raw, "mapped": dict(raw), "errors": [], "valid": True})
                detail = {
                    "importId": imp_id,
                    "filename": str(body.get("filename") or "import.csv"),
                    "status": "staged",
                    "headers": headers,
                    "mapping": dict(body.get("mapping") or {}),
                    "schema": list(body.get("schema") or []),
                    "totalRows": len(rows),
                    "validRows": len(rows),
                    "errorRows": 0,
                    "rows": rows,
                    "createdAt": now_iso,
                    "updatedAt": now_iso,
                }
                self.imports_by_org.setdefault(org_id, {})[imp_id] = detail
                return _json_response(201, detail)
            if (im := re.fullmatch(r"imports/([^/]+)", rest)) and method == "GET":
                d_opt = self.imports_by_org.get(org_id, {}).get(urllib.parse.unquote(im.group(1)))
                return _json_response(200, d_opt) if d_opt else _problem(404, "not_found", "import not found")
            if (im := re.fullmatch(r"imports/([^/]+)/mapping", rest)) and method == "PUT":
                d_opt = self.imports_by_org.get(org_id, {}).get(urllib.parse.unquote(im.group(1)))
                if not d_opt:
                    return _problem(404, "not_found", "import not found")
                d_opt["mapping"] = dict(body.get("mapping") or {})
                d_opt["updatedAt"] = now_iso
                return _json_response(200, d_opt)
            if (im := re.fullmatch(r"imports/([^/]+)/rows", rest)) and method == "PATCH":
                d_opt = self.imports_by_org.get(org_id, {}).get(urllib.parse.unquote(im.group(1)))
                if not d_opt:
                    return _problem(404, "not_found", "import not found")
                for patch in body.get("rows") or []:
                    for r in d_opt["rows"]:
                        if r["rowNumber"] == patch.get("rowNumber"):
                            r["mapped"].update(patch.get("values") or {})
                d_opt["updatedAt"] = now_iso
                return _json_response(200, d_opt)
            if (im := re.fullmatch(r"imports/([^/]+)/commit", rest)) and method == "POST":
                imp_id = urllib.parse.unquote(im.group(1))
                d_opt = self.imports_by_org.get(org_id, {}).get(imp_id)
                if not d_opt:
                    return _problem(404, "not_found", "import not found")
                d_opt["status"], d_opt["committedAt"] = "committed", now_iso
                return _json_response(
                    200,
                    {
                        "importId": imp_id,
                        "batchId": self._next_id("01950000-0000-7000-8f00"),
                        "status": "committed",
                        "committedRows": d_opt["validRows"],
                        "skippedRows": d_opt["errorRows"],
                        "committedAt": now_iso,
                    },
                )
            if (im := re.fullmatch(r"imports/([^/]+)/undo", rest)) and method == "POST":
                imp_id = urllib.parse.unquote(im.group(1))
                d_opt = self.imports_by_org.get(org_id, {}).get(imp_id)
                if not d_opt:
                    return _problem(404, "not_found", "import not found")
                d_opt["status"], d_opt["undoneAt"] = "undone", now_iso
                return _json_response(
                    200, {"importId": imp_id, "status": "undone", "undoneRows": d_opt["validRows"], "undoneAt": now_iso}
                )
            if rest == "exports/csv" and method == "POST":
                cols = list(body.get("columns") or [])
                neutralize = bool(body.get("neutralizeFormulas", False))
                buf = io.StringIO()
                writer = csv.writer(buf)
                writer.writerow(cols)
                for row in body.get("rows") or []:
                    vals = []
                    for col in cols:
                        s = str(row.get(col, ""))
                        if neutralize and s and s[0] in ("=", "+", "-", "@"):
                            s = "'" + s
                        vals.append(s)
                    writer.writerow(vals)
                return {"status": 200, "body": buf.getvalue(), "headers": {"content-type": "text/csv; charset=utf-8"}}
        return None

    def _route_notify(self, env_id: str, body: dict[str, Any]) -> dict[str, Any]:
        now = self.clock()
        channels = _resolve_candidate_channels(body.get("preferredChannels"))
        sub = str(body.get("recipientSubject") or "")
        prefs = self.prefs_by_sub.get(sub)
        urgent = bool(body.get("urgent", False))
        in_quiet, quiet_end = _quiet_hours_window(prefs, now)
        if in_quiet and not urgent and _has_external_channel(channels):
            return self._defer_notify_quiet_hours(env_id, body, prefs, channels, now, quiet_end)
        return self._dispatch_notify_immediate(env_id, body, prefs, channels, now)

    def _defer_notify_quiet_hours(
        self,
        env_id: str,
        body: dict[str, Any],
        prefs: dict[str, Any] | None,
        channels: list[str],
        now: datetime,
        quiet_end: str,
    ) -> dict[str, Any]:
        attempts: list[dict[str, Any]] = []
        chosen_channel = ""
        notification_id = ""
        external_scheduled = False
        in_app_delivered = False

        for ch in channels:
            if not _channel_enabled(prefs, ch):
                attempts.append({"channel": ch, "outcome": "skipped", "reason": "disabled_by_preference"})
                continue
            if ch == "in_app":
                item_id = self._insert_in_app(env_id, body, now)
                in_app_delivered = True
                notification_id = item_id
                if not chosen_channel:
                    chosen_channel = "in_app"
                attempts.append({"channel": "in_app", "outcome": "delivered", "deliveryId": item_id})
                continue
            if ch in ("email", "sms"):
                if external_scheduled:
                    continue
                reason = _external_prereq_failure(body, ch)
                if reason:
                    attempts.append({"channel": ch, "outcome": "skipped", "reason": reason})
                    continue
                delivery_id = self._next_id("01950000-0000-7000-8900")
                external_scheduled = True
                if not chosen_channel:
                    chosen_channel = ch
                if not notification_id:
                    notification_id = delivery_id
                attempts.append(
                    {
                        "channel": ch,
                        "outcome": "deferred_quiet_hours",
                        "reason": "quiet_hours",
                        "deliveryId": delivery_id,
                    }
                )
                continue
            attempts.append({"channel": ch, "outcome": "skipped", "reason": "unsupported_channel"})

        if external_scheduled:
            return {
                "status": "deferred_quiet_hours",
                "chosenChannel": chosen_channel,
                "notificationId": notification_id,
                "delayedUntil": quiet_end,
                "attempts": attempts,
            }
        if in_app_delivered:
            return {
                "status": "delivered",
                "chosenChannel": "in_app",
                "notificationId": notification_id,
                "attempts": attempts,
            }
        return {
            "status": "failed",
            "chosenChannel": "",
            "notificationId": "",
            "attempts": attempts,
        }

    def _dispatch_notify_immediate(
        self,
        env_id: str,
        body: dict[str, Any],
        prefs: dict[str, Any] | None,
        channels: list[str],
        now: datetime,
    ) -> dict[str, Any]:
        attempts: list[dict[str, Any]] = []
        for ch in channels:
            if not _channel_enabled(prefs, ch):
                attempts.append({"channel": ch, "outcome": "skipped", "reason": "disabled_by_preference"})
                continue
            if ch == "in_app":
                item_id = self._insert_in_app(env_id, body, now)
                attempts.append({"channel": "in_app", "outcome": "delivered", "deliveryId": item_id})
                return {
                    "status": "delivered",
                    "chosenChannel": "in_app",
                    "notificationId": item_id,
                    "attempts": attempts,
                }
            if ch in ("email", "sms"):
                reason = _external_prereq_failure(body, ch)
                if reason:
                    attempts.append({"channel": ch, "outcome": "skipped", "reason": reason})
                    continue
                delivery_id = self._next_id("01950000-0000-7000-8900")
                attempts.append({"channel": ch, "outcome": "queued", "deliveryId": delivery_id})
                return {
                    "status": "queued",
                    "chosenChannel": ch,
                    "notificationId": delivery_id,
                    "attempts": attempts,
                }
            attempts.append({"channel": ch, "outcome": "skipped", "reason": "unsupported_channel"})
        return {
            "status": "failed",
            "chosenChannel": "",
            "notificationId": "",
            "attempts": attempts,
        }

    def _insert_in_app(self, env_id: str, body: dict[str, Any], now: datetime) -> str:
        nid = self._next_id("01950000-0000-7000-8900")
        sub = str(body.get("recipientSubject") or "")
        item = {
            "id": nid,
            "environmentId": env_id,
            "recipientSubject": sub,
            "eventKey": str(body.get("eventKey") or ""),
            "title": str(body.get("title") or ""),
            "body": str(body.get("body") or ""),
            "urgent": bool(body.get("urgent", False)),
            "createdAt": _iso_utc(now),
        }
        self.inbox_by_sub.setdefault(sub, []).append(item)
        return nid


def _resolve_candidate_channels(preferred: object) -> list[str]:
    out: list[str] = []
    if isinstance(preferred, list):
        for raw in preferred:
            ch = str(raw).strip()
            if ch and ch not in out:
                out.append(ch)
    return out if out else ["in_app", "email", "sms"]


def _has_external_channel(channels: list[str]) -> bool:
    return "email" in channels or "sms" in channels


def _channel_enabled(prefs: dict[str, Any] | None, ch: str) -> bool:
    if not prefs:
        return ch != "push"
    channel_prefs = prefs.get("channelPrefs")
    if not isinstance(channel_prefs, dict) or ch not in channel_prefs:
        return ch != "push"
    return bool(channel_prefs[ch])


def _external_prereq_failure(body: dict[str, Any], ch: str) -> str:
    if ch == "email":
        if not str(body.get("recipientEmail") or "").strip():
            return "missing_recipient_email"
        if not str(body.get("templateKey") or "").strip() and not str(body.get("body") or "").strip():
            return "missing_template"
        return ""
    if ch == "sms":
        if not str(body.get("recipientPhone") or "").strip():
            return "missing_recipient_phone"
        if not str(body.get("templateKey") or "").strip() and not str(body.get("body") or "").strip():
            return "missing_template"
        return ""
    return "unsupported_channel"


def _parse_clock(raw: str) -> tuple[int, int] | None:
    trimmed = raw.strip()
    if len(trimmed) != 5 or trimmed[2] != ":":
        return None
    try:
        hour, minute = int(trimmed[:2]), int(trimmed[3:])
    except ValueError:
        return None
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        return None
    return hour, minute


def _quiet_hours_window(prefs: dict[str, Any] | None, now: datetime) -> tuple[bool, str]:
    if not prefs or not bool(prefs.get("quietHoursEnabled", False)):
        return False, ""
    start_raw = str(prefs.get("quietHoursStart") or "").strip()
    end_raw = str(prefs.get("quietHoursEnd") or "").strip()
    if not start_raw or not end_raw:
        return True, _iso_utc(now + timedelta(hours=8))
    start_parsed = _parse_clock(start_raw)
    end_parsed = _parse_clock(end_raw)
    if start_parsed is None or end_parsed is None:
        return False, ""
    sh, sm = start_parsed
    eh, em = end_parsed
    start_mins, end_mins = sh * 60 + sm, eh * 60 + em
    if start_mins == end_mins:
        return False, ""
    tz_name = str(prefs.get("timezone") or "").strip() or "UTC"
    try:
        tz: ZoneInfo | Any = ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        tz = UTC
    local_now = now.astimezone(tz)
    now_mins = local_now.hour * 60 + local_now.minute
    if start_mins < end_mins:
        if start_mins <= now_mins < end_mins:
            end_dt = local_now.replace(hour=eh, minute=em, second=0, microsecond=0)
            return True, _iso_utc(end_dt)
        return False, ""
    if now_mins >= start_mins:
        end_dt = (local_now + timedelta(days=1)).replace(hour=eh, minute=em, second=0, microsecond=0)
        return True, _iso_utc(end_dt)
    if now_mins < end_mins:
        end_dt = local_now.replace(hour=eh, minute=em, second=0, microsecond=0)
        return True, _iso_utc(end_dt)
    return False, ""
