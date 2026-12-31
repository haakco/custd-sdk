#!/usr/bin/env python3
"""Refresh the SDK API contract snapshot from the route list and OpenAPI Custd publishes.

Writes contract-fixtures/api/operations.json (every public operation, its declared query
parameters and JSON body fields, and whether the SDKs must cover it) and contract-fixtures/api/examples/<operationId>.json (a minimal and a maximal success
response generated from the OpenAPI schema, for the SDK decode tests). Also writes
contract-fixtures/api/openapi/<service>.json: the part of each service's description that holds the
operations every SDK must cover, which tools/sdkgen generates the SDK clients from.

The source is Custd's published docs directory: https://custd.com/docs/openapi, or a Custd
checkout's packages/frontend/docs-site/static/openapi before it is deployed.

--keep-from names main's contract-fixtures/api: rows main added ahead of a Custd deploy, with their
examples and descriptions, stay until Custd publishes them, so a refresh never deletes them.

Run: uv run --with pyyaml python scripts/sync-api-contract.py --source https://custd.com/docs/openapi
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
import urllib.error
import urllib.request
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
SDKGEN = ROOT / "tools" / "sdkgen"
sys.path.insert(0, str(SDKGEN))
from description import references, trim

SERVICES = (
    "accounting-api",
    "admin-api",
    "alerts-api",
    "analytics-api",
    "app-delivery",
    "billing",
    "dashboards-api",
    "files-api",
    "identity-api",
    "ingest-api",
    "notification-api",
    "processing-api",
    "project-secrets",
    "schema-registry",
    "workflow-api",
)
# app-delivery serves app hosting and identity-api serves identity/auth-domain routes; the admin-api document describes both.
# notification-api serves campaign email (in admin-api.openapi.yaml) and app notifications (in notification-api.openapi.yaml).
OPENAPI: dict[str, tuple[str, ...]] = {
    "accounting-api": ("accounting-api.openapi.yaml",),
    "admin-api": ("admin-api.openapi.yaml",),
    "alerts-api": ("alerts-api.openapi.yaml",),
    "app-delivery": ("admin-api.openapi.yaml",),
    "identity-api": ("admin-api.openapi.yaml",),
    "notification-api": ("admin-api.openapi.yaml", "notification-api.openapi.yaml"),
    "analytics-api": ("analytics-api.openapi.yaml",),
    "dashboards-api": ("dashboards-api.openapi.yaml",),
    "files-api": ("files-api.openapi.yaml",),
    "processing-api": ("processing-api.openapi.yaml",),
    "project-secrets": ("project-secrets.openapi.yaml",),
    "workflow-api": ("workflow-api.openapi.yaml",),
}
# Every published description, for the generated clients.
DESCRIPTIONS = (
    "accounting-api",
    "admin-api",
    "alerts-api",
    "analytics-api",
    "billing",
    "dashboards-api",
    "files-api",
    "ingest-api",
    "notification-api",
    "processing-api",
    "project-secrets",
    "schema-registry",
    "support-api",
    "workflow-api",
)
OPERATIONS = "api-operations.json"
INFRASTRUCTURE = re.compile(r"^/(debug|internal|metrics|health|healthz|readyz|ready)(/|$)")
METHODS = ("get", "post", "put", "patch", "delete")
OUT = ROOT / "contract-fixtures" / "api"


def exclusion(method: str, path: str, router_mount: bool = False) -> str | None:
    """The reason an operation is not an SDK call, or None when every SDK must cover it."""
    if router_mount:
        # Custd catalogues a router mount so its validator sees it; nothing is served at that path.
        return "router mount prefix with no operation at this exact path"
    if method == "OPTIONS":
        return "browser CORS preflight"
    if path == "/mcp":
        return "MCP protocol transport; application routes own the SDK calls"
    if path.startswith("/mcp/oauth/"):
        return "OAuth client metadata document an MCP client names when it signs in"
    if INFRASTRUCTURE.match(path) or path == "/api/v1/health":
        return "infrastructure, debug or private internal transport"
    if path.startswith(("/directory-stores/", "/auth-slots/")):
        # Served only on the auth-domain actuator's private mutual-TLS listener to Custd's own worker.
        return "private mutual-TLS auth-domain actuator transport"
    if path.startswith(("/oauth/", "/admin/identities")):
        return "identity-provider callback or gateway hook"
    if path == "/oauth2/register":
        return "OAuth 2.0 dynamic client registration protocol endpoint"
    if path.startswith("/.well-known/oauth"):
        return "OAuth discovery protocol"
    if path == "/api/v1/public-domain-lookups":
        return "lookup page for visitors without a login; a tenant reads its own domains' checks and history"
    if path == "/api/v1/github/webhooks":
        return "signed GitHub App webhook delivery; GitHub is its only caller"
    if path.startswith("/v1/webhooks/sms/bulksms"):
        return "inbound BulkSMS delivery/reply webhook callback"
    return None


class Examples:
    """Builds example values from OpenAPI schemas; minimal sends required fields with null lists.

    A schema that refers back to itself stops at the repeat: a list of it is empty and an optional
    property of it is left out, the shapes the server sends at the end of a recursive value.
    """

    REPEAT = object()

    def __init__(self, schemas: dict) -> None:
        self.schemas = schemas

    def value(self, schema: dict, minimal: bool, seen: frozenset = frozenset()) -> object:
        if "$ref" in schema:
            name = schema["$ref"].rsplit("/", 1)[-1]
            if name in seen:
                return Examples.REPEAT
            return self.value(self.schemas[name], minimal, seen | {name})
        for union in ("oneOf", "anyOf"):
            if schema.get(union):
                return self.value(schema[union][0], minimal, seen)
        if schema.get("allOf"):
            merged: dict = {"type": "object", "properties": {}, "required": []}
            for part in schema["allOf"]:
                part = self.schemas[part["$ref"].rsplit("/", 1)[-1]] if "$ref" in part else part
                merged["properties"].update(part.get("properties", {}))
                merged["required"] += part.get("required", [])
            return self.value(merged, minimal, seen)
        types = schema.get("type", "object")
        types = types if isinstance(types, list) else [types]
        nullable = "null" in types
        kind = next((t for t in types if t != "null"), "object")
        if minimal and nullable and kind == "array":
            return None
        if "enum" in schema:
            return schema["enum"][0]
        if kind == "object":
            return self.object(schema, minimal, seen)
        if kind == "array":
            item = schema.get("items", {})
            value = [] if minimal else self.value(item, minimal, seen)
            return [] if minimal or value is Examples.REPEAT else [value]
        return self.scalar(kind, schema.get("format"))

    def object(self, schema: dict, minimal: bool, seen: frozenset) -> dict:
        properties = schema.get("properties", {})
        required = set(schema.get("required", []))
        names = [n for n in properties if n != "$schema" and (not minimal or n in required)]
        if not properties and isinstance(schema.get("additionalProperties"), dict) and not minimal:
            return {"key": self.value(schema["additionalProperties"], minimal, seen)}
        values = {n: self.value(properties[n], minimal, seen) for n in names}
        return {n: (None if v is Examples.REPEAT else v) for n, v in values.items()
                if v is not Examples.REPEAT or n in required}

    @staticmethod
    def scalar(kind: str, fmt: str | None) -> object:
        if kind == "integer":
            return 1
        if kind == "number":
            return 1.5
        if kind == "boolean":
            return True
        return {
            "date-time": "2026-11-20T06:00:00Z",
            "date": "2026-11-20",
            "uuid": "0198a3b2-0000-7000-8000-000000000001",
            "uri": "https://example.com/",
            "email": "person@example.com",
        }.get(fmt or "", "example")


def fetch(source: str, name: str) -> bytes:
    """One published file; a missing file or failed request raises, so a run never syncs half a source."""
    with urllib.request.urlopen(f"{source}/{name}", timeout=60) as response:
        return response.read()


def fetch_description(source: str, service: str, listed: set[str]) -> bytes | None:
    """A service's description, or None before Custd publishes the service. One whose operations are listed must have it."""
    try:
        return fetch(source, f"{service}.openapi.yaml")
    except urllib.error.URLError as error:
        missing = isinstance(error.reason, FileNotFoundError) or getattr(error, "code", None) == 404
        if missing and service not in listed:
            return None
        raise


def openapi_operations(documents: dict[str, dict]) -> tuple[dict, dict]:
    """Maps (service, METHOD, path) to the OpenAPI operation, and the schemas by service."""
    operations, schemas = {}, {}
    for service, names in OPENAPI.items():
        merged_schemas: dict = {}
        for name in names:
            document = documents[name]
            merged_schemas.update(document.get("components", {}).get("schemas", {}))
            for path, item in document.get("paths", {}).items():
                for method in METHODS:
                    if method in item:
                        operations[(service, method.upper(), path)] = item[method]
        schemas[service] = merged_schemas
    return operations, schemas


def query_parameters(operation: dict) -> list[dict]:
    """The query parameters an operation declares, so each SDK can prove it can send them."""
    return [
        {"name": p["name"], "required": bool(p.get("required"))}
        for p in operation.get("parameters", [])
        if p.get("in") == "query"
    ]


def body_fields(operation: dict, schemas: dict) -> list[dict]:
    """The top-level fields of a JSON object body, so each SDK can prove what it sends. A body that is
    not an object with named fields, such as an upload or a free-form map, declares none."""
    body = operation.get("requestBody", {})
    schema = body.get("content", {}).get("application/json", {}).get("schema", {})
    while "$ref" in schema:
        schema = schemas[schema["$ref"].rsplit("/", 1)[-1]]
    if schema.get("additionalProperties"):
        return []
    required = set(schema.get("required") or []) if body.get("required") else set()
    return [{"name": name, "required": name in required}
            for name in schema.get("properties") or {} if name != "$schema"]


def write_descriptions(documents: dict[str, dict], entries: list[dict], keep_from: Path | None) -> None:
    """The operations every SDK must cover, with the schemas they use, one file per service."""
    wanted = {(e["method"], e["path"]) for e in entries if e["sdk"] == "required"}
    trimmed = {service: trim(documents[f"{service}.openapi.yaml"], wanted) for service in DESCRIPTIONS}
    if keep_from:
        keep_unpublished_descriptions(trimmed, wanted, keep_from)
    shutil.rmtree(OUT / "openapi", ignore_errors=True)
    (OUT / "openapi").mkdir()
    for service, description in trimmed.items():
        if description["paths"]:
            (OUT / "openapi" / f"{service}.json").write_text(json.dumps(description, indent=2) + "\n", encoding="utf-8")


def keep_unpublished_descriptions(trimmed: dict[str, dict], wanted: set[tuple[str, str]], keep_from: Path) -> None:
    """Adds the operations keep_from describes that Custd does not publish yet, and the schemas they still lack."""
    published = {(method.upper(), path) for description in trimmed.values()
                 for path, item in description["paths"].items() for method in item}
    for file in sorted((keep_from / "openapi").glob("*.json")):
        kept = trim(json.loads(file.read_text(encoding="utf-8")), wanted - published)
        description = trimmed[file.stem]
        for path, item in kept["paths"].items():
            description["paths"].setdefault(path, {}).update(item)
        schemas = kept["components"]["schemas"] | description["components"]["schemas"]
        # A published schema replaces the kept one, and may no longer reach everything the kept one did.
        description["components"]["schemas"] = {n: schemas[n] for n in sorted(references(description["paths"], schemas))}


def success_schema(operation: dict) -> dict | None:
    for status, response in sorted(operation.get("responses", {}).items()):
        if status.startswith("2"):
            content = response.get("content", {})
            for media in ("application/json", "application/problem+json"):
                if media in content:
                    return content[media].get("schema")
            return None
    return None


def keep_unpublished(entries: list[dict], keep_from: Path) -> list[str]:
    """Adds the rows keep_from has that Custd does not publish yet, with their examples."""
    published_ids = {e["id"] for e in entries}
    published_routes = {(e["method"].upper(), e["path"]) for e in entries}
    kept = [
        e for e in json.loads((keep_from / "operations.json").read_text(encoding="utf-8"))["operations"]
        if e["id"] not in published_ids and (e["method"].upper(), e["path"]) not in published_routes
    ]
    for entry in kept:
        if "example" in entry:
            shutil.copyfile(keep_from / entry["example"], OUT / entry["example"])
    entries.extend(kept)
    return [e["id"] for e in kept]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", required=True,
                        help="published docs URL, or a local directory with the same files")
    parser.add_argument("--keep-from", type=Path,
                        help="main's contract-fixtures/api, whose unpublished rows are kept")
    args = parser.parse_args()
    source = args.source.rstrip("/")
    if "://" not in source:
        source = Path(source).resolve().as_uri()
    inputs = {OPERATIONS: fetch(source, OPERATIONS)}
    catalogue = json.loads(inputs[OPERATIONS].decode("utf-8"))
    listed = {op["service"] for op in catalogue["operations"]}
    documents = {f"{s}.openapi.yaml": {"paths": {}} for s in DESCRIPTIONS}
    for service in DESCRIPTIONS:
        if data := fetch_description(source, service, listed):
            inputs[f"{service}.openapi.yaml"] = data
            documents[f"{service}.openapi.yaml"] = yaml.safe_load(data.decode("utf-8"))
    by_route, schemas = openapi_operations(documents)

    examples_dir = OUT / "examples"
    shutil.rmtree(examples_dir, ignore_errors=True)
    examples_dir.mkdir(parents=True)

    entries = []
    for op in catalogue["operations"]:
        if op["service"] not in SERVICES:
            continue
        entry = {"id": f"{op['service']} {op['method']} {op['path']}", "service": op["service"],
                 "method": op["method"], "path": op["path"]}
        reason = exclusion(op["method"], op["path"], op.get("routerMount", False))
        entry["sdk"] = "excluded" if reason else "required"
        if reason:
            entry["reason"] = reason
        spec = by_route.get((op["service"], op["method"], op["path"]))
        if spec and spec.get("operationId"):
            entry["operationId"] = spec["operationId"]
            query = query_parameters(spec)
            if query:
                entry["query"] = query
            fields = body_fields(spec, schemas[op["service"]])
            if fields:
                entry["body"] = fields
            schema = success_schema(spec)
            if schema and not reason:
                builder = Examples(schemas[op["service"]])
                example = {"minimal": builder.value(schema, True), "maximal": builder.value(schema, False)}
                (examples_dir / f"{spec['operationId']}.json").write_text(
                    json.dumps(example, indent=2, sort_keys=True) + "\n", encoding="utf-8")
                entry["example"] = f"examples/{spec['operationId']}.json"
        entries.append(entry)

    kept = keep_unpublished(entries, args.keep_from) if args.keep_from else []
    entries.sort(key=lambda e: e["id"])
    snapshot = {
        "source": {
            "apiReviewedAt": catalogue.get("reviewed_at", ""),
            "sha256": {name: hashlib.sha256(data).hexdigest() for name, data in sorted(inputs.items())},
        },
        "operations": entries,
    }
    (OUT / "operations.json").write_text(json.dumps(snapshot, indent=2) + "\n", encoding="utf-8")
    write_descriptions(documents, entries, args.keep_from)
    required = sum(e["sdk"] == "required" for e in entries)
    print(f"{len(entries)} operations, {required} required, {len(entries) - required} excluded")
    for row in kept:
        print(f"kept from main, not published by Custd yet: {row}")


if __name__ == "__main__":
    main()
