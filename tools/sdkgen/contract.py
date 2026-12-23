"""Joins the API descriptions with areas.yaml: every operation the SDKs must cover, in its area."""

from __future__ import annotations

import json
from pathlib import Path

import yaml

from description import METHODS, Reader, Unsupported, reached, under
from names import Area, Contract

HERE = Path(__file__).resolve().parent
FIXTURES = HERE.parent.parent / "contract-fixtures" / "api"
KEYS = {"complete", "undescribed", "waiting", "secrets", "areas"}


def load() -> Contract:
    """The committed contract."""
    descriptions = {path.stem: json.loads(path.read_text(encoding="utf-8"))
                    for path in sorted((FIXTURES / "openapi").glob("*.json"))}
    config = yaml.safe_load((HERE / "areas.yaml").read_text(encoding="utf-8"))
    rows = json.loads((FIXTURES / "operations.json").read_text(encoding="utf-8"))["operations"]
    check_described(descriptions, config, {f"{r['method']} {r['path']}" for r in rows if r["sdk"] == "required"})
    return join(descriptions, config)


def check_described(descriptions: dict[str, dict], config: dict, required: set[str]) -> None:
    """The descriptions and `undescribed` together hold exactly the operations the SDKs must cover."""
    described = {f"{method.upper()} {path}" for spec in descriptions.values() for path, item in spec["paths"].items()
                 for method in item}
    differ = required ^ (described | set(config.get("undescribed") or {}))
    if differ:
        raise Unsupported("operations.json and contract-fixtures/api/openapi disagree; run `just sync-api-contract`, or "
                          f"list an operation Custd does not describe under `undescribed`: {', '.join(sorted(differ))}")


def join(descriptions: dict[str, dict], config: dict) -> Contract:
    if set(config) - KEYS:
        raise Unsupported(f"areas.yaml has unknown keys {sorted(set(config) - KEYS)}")
    readers = [Reader(spec, service) for service, spec in descriptions.items()]
    contract = Contract(
        areas={name: Area(name, area["service"], area["title"]) for name, area in config["areas"].items()},
        models={key: model for r in readers for key, model in r.models.items() if key not in r.failed},
        refused={}, refused_in={}, waiting=config.get("waiting") or {},
        schemas={r.key(name) for r in readers for name in r.schemas}, complete=config.get("complete", False))
    prefixes = {name: area["paths"] for name, area in config["areas"].items()}
    unplaced = []
    for reader in readers:
        for op in reader.operations:
            contract.areas.get(area_of(reader.service, op.path, contract, prefixes), Area("", "", "", unplaced)) \
                .operations.append(op)
        for op_id, refusal in reader.refused.items():
            contract.refused[op_id] = refusal.reason
            contract.refused_in.setdefault(area_of(reader.service, refusal.path, contract, prefixes), []).append(op_id)
    if unplaced or "" in contract.refused_in:
        raise Unsupported("areas.yaml has no area for: " + ", ".join(
            [f"{op.id} ({op.service} {op.path})" for op in unplaced] + contract.refused_in.get("", [])))
    check_areas(contract, prefixes)
    mark_secrets(contract, config.get("secrets") or {})
    for name, area in contract.areas.items():
        area.operations.sort(key=lambda op: (prefixes[name].index(matched(op.path, prefixes[name])), op.path,
                                             METHODS.index(op.method.lower())))
        for key in reached((t for op in area.operations for t in op.types()), contract.models):
            contract.models[key].areas.append(name)
    return contract


def matched(path: str, prefixes: list[str]) -> str:
    """The longest of the prefixes the path is under, or nothing."""
    return max((p for p in prefixes if under(path, p)), key=len, default="")


def area_of(service: str, path: str, contract: Contract, prefixes: dict[str, list[str]]) -> str:
    """The area with the longest matching prefix, so one area can take a part of another's paths."""
    found = {name: matched(path, prefixes[name]) for name, area in contract.areas.items() if area.service == service}
    longest = max(found.values(), key=len, default="")
    names = [name for name, prefix in found.items() if prefix == longest]
    if longest and len(names) > 1:
        raise Unsupported(f"areas.yaml gives {longest} to both {' and '.join(names)}")
    return names[0] if longest else ""


def check_areas(contract: Contract, prefixes: dict[str, list[str]]) -> None:
    empty = [name for name, area in contract.areas.items() if not area.operations and name not in contract.refused_in]
    if empty:
        raise Unsupported(f"areas.yaml has areas without an operation: {', '.join(empty)}")
    for name, area in contract.areas.items():
        paths = {op.path for op in area.operations}
        unused = [p for p in prefixes[name] if not any(matched(path, prefixes[name]) == p for path in paths)]
        if unused and name not in contract.refused_in:
            raise Unsupported(f"areas.yaml area {name} has paths without an operation: {', '.join(unused)}")
    ids = [op.id for area in contract.areas.values() for op in area.operations] + list(contract.refused)
    twice = sorted({op_id for op_id in ids if ids.count(op_id) > 1})
    if twice:
        raise Unsupported(f"two operations share an operationId: {', '.join(twice)}")
    corrected = set(contract.waiting) - set(contract.refused)
    if corrected:
        raise Unsupported(f"areas.yaml waits for {', '.join(sorted(corrected))}, which can now be read; remove the "
                          "entries, so every SDK generates them")


def mark_secrets(contract: Contract, secrets: dict[str, list[str]]) -> None:
    for key, wires in secrets.items():
        model = contract.models.get(key)
        for wire in wires:
            found = [f for f in model.fields if f.wire == wire] if model else []
            if not found:
                raise Unsupported(f"areas.yaml marks {key}.{wire} as secret, but no operation sends or returns it")
            found[0].secret = True
