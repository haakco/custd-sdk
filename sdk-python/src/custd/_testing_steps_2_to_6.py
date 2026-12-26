"""In-memory Steps 2–6 route handlers for :class:`FakeCustd`."""

from __future__ import annotations

import base64
import csv
import io
import json
import re
import urllib.parse
from datetime import UTC, datetime, timedelta
from typing import Any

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


def _first_query(query: dict[str, list[str]], key: str) -> str:
    vals = query.get(key)
    return vals[0] if vals else ""


class FakeSteps2To6Router:
    """In-memory state and HTTP handlers for Steps 2–6 routes."""

    def __init__(self, audit_events: list[dict[str, Any]]) -> None:
        self._audit_events = audit_events
        self._seq = 0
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

    def _next_id(self, prefix: str) -> str:
        self._seq += 1
        return f"{prefix}-{self._seq:012d}"

    def add_org_member(self, org_id: str, member: dict[str, Any]) -> None:
        entry = dict(member)
        entry.setdefault("joinedAt", _iso_utc(datetime.now(UTC)))
        entry.setdefault("roles", [entry.get("role", "member")])
        entry.setdefault("permissions", [])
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
        now_iso = _iso_utc(datetime.now(UTC))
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
            exp = _iso_utc(datetime.now(UTC) + timedelta(hours=72))
            role = str(body.get("role") or "member")
            inv = {
                "invitationId": inv_id,
                "email": str(body.get("email") or ""),
                "role": role,
                "roles": list(body.get("roles") or [role]),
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
                "createdBy": str(body.get("createdBy") or ""),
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
        now_iso = _iso_utc(datetime.now(UTC))
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/notify", path):
            if method == "POST":
                env_id = urllib.parse.unquote(m.group(1))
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
                    "createdAt": now_iso,
                }
                self.inbox_by_sub.setdefault(sub, []).append(item)
                return _json_response(
                    200,
                    {
                        "status": "delivered",
                        "chosenChannel": "in_app",
                        "notificationId": nid,
                        "attempts": [{"channel": "in_app", "outcome": "delivered"}],
                    },
                )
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
                self.prefs_by_sub[sub] = prefs
                return _json_response(200, prefs)
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/jobs", path):
            env_id = urllib.parse.unquote(m.group(1))
            if method == "POST":
                jid = self._next_id("01950000-0000-7000-8a00")
                job = {
                    "id": jid,
                    "environmentId": env_id,
                    "jobKey": str(body.get("jobKey") or ""),
                    "targetUrl": str(body.get("targetUrl") or ""),
                    "status": "queued",
                    "attempts": 0,
                    "maxAttempts": int(body.get("maxAttempts") or 5),
                    "runAfter": str(body.get("runAfter") or now_iso),
                    "createdAt": now_iso,
                    "updatedAt": now_iso,
                }
                self.jobs[jid] = job
                return _json_response(201, job)
            if method == "GET":
                return _json_response(200, {"jobs": list(self.jobs.values())})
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
                job_opt["status"] = "cancelled" if action == "cancel" else "queued"
                job_opt["updatedAt"] = now_iso
                return _json_response(200, job_opt)
        if m := re.fullmatch(r"/v1/notifications/environments/([^/]+)/organisations/([^/]+)/webhooks(?:/(.*))?", path):
            env_id, org_id, rest = urllib.parse.unquote(m.group(1)), urllib.parse.unquote(m.group(2)), m.group(3) or ""
            return self._handle_webhooks(method, env_id, org_id, rest, body, now_iso)
        return None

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
        now_iso = _iso_utc(datetime.now(UTC))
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
