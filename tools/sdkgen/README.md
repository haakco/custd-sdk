# SDK client generator

Writes types, routes and plain calls for all five SDKs from Custd's API descriptions. Sign-in, retries and
errors stay in each SDK's own transport, which the generated code calls.

| Task | Command |
| --- | --- |
| Refresh the API descriptions from Custd, then regenerate | `just sync-api-contract [<dir>]` |
| Regenerate after changing a name or template | `just generate-clients [--sdk <l>]`, then `pnpm -C sdk-js run build` |
| Check the committed code is current | `just generate-clients --check [--sdk <l>]` |
| Run the generator's tests and the check | `just test-sdkgen` |

`<l>` is `go`, `js`, `python`, `php` or `rust`. A run needs `uv` and the formatter of each SDK it writes:
`gofmt`, `rustfmt` and the installed `sdk-js` packages. CI runs the tests and the check in the `sdkgen` job.
The hourly contract sync regenerates the clients on its pull request.

## Files

| File | Holds |
| --- | --- |
| `contract-fixtures/api/openapi/<service>.json` | Every operation the SDKs must cover, with the schemas it uses. Written by the sync. |
| `areas.yaml` | Every operation's area, the secret fields, and what cannot be generated yet. |
| `names/<l>.yaml` | One SDK's clients, public names and handwritten operations. |
| `languages/<l>.py`, `templates/<l>*.jinja` | One SDK's types, templates and formatter. |
| `php-arguments.json` | The PHP constructor argument order that shipped. The generator updates it: a new optional argument goes last, so positional callers are never shifted. |
| `description.py`, `contract.py`, `names.py` | Read the descriptions, group them into areas, and give them one SDK's names. |
| `generate.py` | Renders, formats, then writes or compares. |

## Rules

- Never edit a generated file. Change the API description, a names file or a template.
- Anything the reader does not know is refused with its place, and stops the run once an SDK generates that area.
  When a run stops, nothing is written.
- An inline enum is named after its type and field: `Thing.state` becomes `ThingState`. If that name is taken,
  name the enum in Custd's description.
- A field that may be null is nullable in every language. A null list reads as an empty list.
- The run never replaces a handwritten file. Delete the handwritten client in the change that generates it.
- `limits` are documentation. An SDK never checks them; the server does.
- Every generated type hides its `secret` fields from debug output, `repr`, `var_dump` and logs.

## Areas

An area is a group of operations with one name in all languages. An operation belongs to the area of its service
with the longest matching path. The run stops on an operation without an area, so a new route needs a decision
only when no existing path covers it. `areas.yaml` also holds:

- `undescribed`: operations Custd does not describe. They stay handwritten.
- `waiting`: operations Custd describes wrongly. Every SDK leaves them out, and they stay handwritten. Once the
  description is corrected the run stops until the entry is removed.
- `secrets`: fields that hold a secret, by schema.
- `complete`: the switch described next.

## While the move is under way

An SDK generates an area when both are true:

1. `clients` in its names file lists the area.
2. Its language module has no `READY`, or `READY` lists the area.

`READY` lets a names file be written in full before the templates can render it. Add an area to `READY` when its
templates work, and delete `READY` when they render every area. Areas that are off stay handwritten, and the check
passes without them.

**The finished state is one switch: `complete: true` in `areas.yaml`.** From then on every run and CI fail when an
SDK has a `READY` list, leaves an area without a client, or `waiting` still has an entry. An area whose operations
are all `handwritten` needs a client only when they have types, which go in that client's file.

## Names file

```yaml
clients:            # The client class and file that hold an area's calls. Several areas may share one client.
                    # Two clients never share a file. One client may span several, as in Rust.
  notification_webhooks: {client: NotificationWebhookAdminClient, file: admin_notification_webhooks}
operations:         # Only what cannot be derived from the operationId.
  createNotificationWebhook: {method: Create}
types:              # Only where the public name differs from the schema name.
  admin-api:NotificationWebhookKind: NotificationWebhookSubscriptionKind
  admin-api:AccountingEvidenceUnit: {name: MeasurementUnit, values: {"1": One}}
handwritten:        # Calls that stay by hand, each with its reason. Their types are still generated.
  uploadSomething: Multipart upload with progress.
```

- A type key is `service:Schema`. An inline enum has one too, such as `admin-api:ThingState`.
- `values` names the constants of enum values that give no usable name: empty, starting with a digit, or `Self`
  and `Class`. Only an SDK that writes constants needs them.
- Give several schemas one public name when they are the same type; the run stops if their fields differ.
- `client` in an operation's entry puts that one call in another client than its area's. If no area names that client,
  give its `file` too, in the entry of one of its operations; it takes its other keys from the operation's area.
  Without a `file`, the call goes in that client's first file.
- `title` on a client replaces its documentation. The extra keys of a client's file come from its first area there.
- Keys a language adds, such as `flatten` or `namespace`, go in the entry they affect. The shared code ignores
  them; the language module documents them in its names file.
- The run stops on an unknown area, operation or type, on two methods of one client with one name, and on two
  different types with one name.

## Write a language module

`languages/<l>.py` defines:

| Name | Is |
| --- | --- |
| `render(areas, models, names, state) -> dict[str, str]` | Every file by path from the repository root, before formatting |
| `method_name(op) -> str` | The public method name when the names file gives none |
| `type_name(model, names) -> str` | The public type name when the names file gives none. It must be unique in the SDK, so PHP can include a namespace. |
| `SOURCES` | The globs that can hold generated files, to remove those no longer written |
| `FORMATTERS` | Commands by file suffix, run in the SDK's directory with the text on standard input |
| `STATE` (optional) | A JSON file beside `generate.py`. `state` is its content; what `render` leaves in it is written back. Its keys are the module's own. |
| `READY` (optional) | See above |

Every generated file starts with a comment that holds the marker text in `generate.py`. A module must stop with
`Unsupported`, naming the operation, on anything its templates do not support. `require_plain` in
`languages/common.py` does that for the first templates, which send only text in the path, optional text in the
query and flat JSON bodies. Replace it as your templates grow. Tests of one language go in `languages/test_<l>.py`;
`fixtures.py` builds small descriptions.

### What render receives

All names are already public. The classes are in `description.py` and `names.py`.

- **`areas`**: the `Area`s that are on, each with `name`, `service`, `title`, `operations` to generate, and
  `handwritten`: the operations whose types you generate but not the call. The order is stable: by path, then
  create, read, update, delete.
- **`models`**: every `Model` those operations reach, handwritten ones included, by public name.
- **`names`**: `names.clients(areas)` groups the operations into `Client`s with `name`, `file`, `title`,
  `operations`, `entry` and `areas`, each area holding only that client's operations. Use it, not `areas`, to place
  a call. `operations` is empty when every call of a client is handwritten: write only its types, no client class.
  A client that spans several files is returned once for each, with only what that file holds.
  `names.operation(op)` and `names.type(model)` return the names file's entry, for your extra keys.
  `names.constants(model)` returns each enum value with its constant name in PascalCase.

**`Operation`**

| Field | Holds |
| --- | --- |
| `name`, `id`, `summary` | The public method name, the operationId and the documentation |
| `method`, `path` | `POST` and the full path, with `{name}` placeholders |
| `auth` | `bearer`; `none`: send no token; `optional`: a token or none; `mobile-key`: the `X-Custd-Mobile-Key` header |
| `path_params` | `Field`s in the order of the path. Text, integer or enum; escape each. |
| `query`, `headers`, `cookies` | `Field`s, required or not. `Idempotency-Key` and `If-None-Match` are headers. A list in the query is sent as one comma-separated value. |
| `body` | A `Body` or nothing |
| `result` | A `Result`, always present |
| `other_results` | What it answers instead when a query parameter such as `format` asks for it |
| `result_headers` | The answer's documented headers, such as `ETag`. `Content-Type` is left out. |

**`Body`** has `required` (when false, the caller may leave the body out) and a `kind`:

| Kind | Send |
| --- | --- |
| `json` | `type`, a model, as JSON |
| `form` | `type`, a model, as a URL-encoded form |
| `empty` | `{}`; the method takes no argument for it |
| `text` | The caller's text, such as CSV, as `media[0]` |
| `bytes` | The caller's bytes. `media` lists the content types; with more than one, the caller chooses. |
| `multipart` | One file, `fields[0]`. `media` lists the content types the file may have. |

**`Result`** has a `kind`:

| Kind | Return |
| --- | --- |
| `json` | `type`: a `ref`, or a bare `list`, `map` or `any` |
| `none` | Nothing: no content, or an object without fields |
| `text` | Text such as CSV; `media` names it |
| `bytes` | A file; `media` names its content types |
| `redirect` | Nothing: the answer is a redirect in `result_headers`. Do not follow it. |

**`Field`** (a property or a parameter)

| Field | Holds |
| --- | --- |
| `wire` | The name to send and read. Not always an identifier: `std-dev`, `2xx`. |
| `type` | A `Type` |
| `required` | Whether it is always sent or answered |
| `nullable` | Whether it can be null. Independent of `required`. |
| `doc`, `limits` | Documentation. `limits` is sentences such as `1 to 50 items. Default 25.`, integer enums included. |
| `secret` | Whether to hide it |

**`Type`** has a `kind`, a `name` for `ref` and `enum`, and an `item` for `list` and `map`:

| Kind | On the wire |
| --- | --- |
| `string`, `integer`, `number`, `boolean` | As in JSON. An integer enum is a plain integer. Dates and UUIDs are text. |
| `datetime` | RFC 3339 text |
| `bytes` | Base64 text; in a multipart body, the file |
| `any` | Any JSON value, null included |
| `list`, `map` | A list, or an object with free keys, of `item`. One inside another may be null too, and reads as empty. |
| `ref`, `enum` | The model called `name` |

**`Model`**

| Field | Holds |
| --- | --- |
| `name`, `doc` | The public name and the documentation |
| `fields` | An object's `Field`s, required ones first |
| `values` | An enum's wire values. An enum has values and no fields. |
| `one_of` | Fields of which exactly one is set, or empty. Say so in the documentation. |
| `sent`, `received` | Whether a request or an answer holds it, directly or inside another model |
| `areas` | Every area that reaches it, whether or not that area is on. A model in one area can live beside its client; one in several needs a shared place. |
| `schemas` | The `service:Schema` keys it stands for |
| `owner`, `owner_field` | For an enum written inside an object: that object's public name, and the field's wire name. Empty for a named enum and for the enum of a parameter. |

By default an inline enum is named after its schema and field. To name it after the public type instead, let
`type_name` return `model.owner + pascal(model.owner_field)` when `model.owner` is set; the owner already has its
public name then. A name in the names file still wins.

To write each type once, call `placed_models(names.clients(areas), models)` from `names.py`: it returns the models only
one file needs, by file, and the list that several files share. `models_of` repeats a shared type in every file.
`reached` in `description.py` and `models_of` in `languages/common.py` list the models behind some types or areas.
A model may contain itself through a list.

## Turn an area on

1. Give it a client in the names file, and names for what the derived ones would break.
2. Add it to `READY` if the module still has one.
3. Delete the handwritten client, and the handwritten types of calls that stay by hand, run `just generate-clients --sdk <l>`, and export the new client.
4. Run the SDK's tests, the surface conformance suite included.
