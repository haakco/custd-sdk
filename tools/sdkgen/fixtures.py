"""Small API descriptions for the generator's tests."""

from contract import join
from description import Model, Reader
from names import Contract

PATH = "/api/v1/admin/things"
STRING = {"type": "string"}
CONFIG = {"areas": {"things": {"service": "admin-api", "title": "Things.", "paths": [PATH]}}}
CLIENTS = {"things": {"client": "ThingClient", "file": "things", "namespace": "Thing"}}


def json_content(schema: dict) -> dict:
    return {"application/json": {"schema": schema}}


def ref(name: str) -> dict:
    return {"$ref": f"#/components/schemas/{name}"}


def operation(op_id: str = "saveThing", **changes: object) -> dict:
    """An operation that sends and returns Thing, with the changes; None removes a key."""
    op = {"operationId": op_id, "summary": "Save a thing", "security": [{"bearerAuth": []}],
          "requestBody": {"required": True, "content": json_content(ref("Thing"))},
          "responses": {"200": {"description": "Saved", "content": json_content(ref("Thing"))},
                        "default": {"description": "No"}}}
    return {key: value for key, value in (op | changes).items() if value is not None}


def thing(properties: dict, required: tuple = ()) -> dict:
    return {"type": "object", "description": "A thing.", "properties": properties, "required": list(required)}


def document(op: dict, method: str = "post", path: str = PATH, **schemas: dict) -> dict:
    return {"paths": {path: {method: op}}, "components": {"schemas": {"Thing": thing({"name": STRING}), **schemas}}}


def spec(properties: dict, required: tuple = (), **schemas: dict) -> dict:
    """One operation that sends and returns a Thing with these properties."""
    return document(operation(), Thing=thing(properties, required), **schemas)


def contract(description: dict, **config: object) -> Contract:
    return join({"admin-api": description}, CONFIG | config)


def model(properties: dict, required: tuple = (), **schemas: dict) -> Model:
    """Thing as the reader gives it, with type names cut to the schema name."""
    reader = Reader(spec(properties, required, **schemas), "admin-api")
    if reader.refused:
        raise AssertionError(reader.refused)
    return reader.models["admin-api:Thing"]


# A field of each kind the first templates support, for the type mapping of a language.
FIELDS = {
    "required": (STRING, True),
    "optional": (STRING, False),
    "required null": ({"type": ["string", "null"]}, True),
    "optional null": ({"type": ["string", "null"]}, False),
    "null list": ({"type": ["array", "null"], "items": {"type": "integer"}}, True),
    "optional number": ({"type": "integer"}, False),
}


def types(function: object) -> list[str]:
    """What a language's type function gives each of FIELDS."""
    return [function(model({"value": schema}, ("value",) if required else ()).fields[0])
            for schema, required in FIELDS.values()]
