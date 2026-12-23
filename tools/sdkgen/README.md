# SDK client generator

Writes types, routes and plain calls for all five SDKs from Custd's API description. Sign-in, retries and
errors stay in each SDK's own transport, which the generated code calls.

Today it generates one area: notification webhooks.

| Task | Command |
| --- | --- |
| Refresh the API description from Custd, then regenerate | `just sync-api-contract [<dir>]` |
| Regenerate after changing a name or template | `just generate-clients`, then `pnpm -C sdk-js run build` |
| Check the committed code is current | `just generate-clients --check` |
| Run the generator's tests and the check | `just test-sdkgen` |

It needs `uv`, `gofmt`, `rustfmt` and the installed `sdk-js` packages. CI runs the check in the `sdkgen` job.
The hourly contract sync regenerates the clients on its pull request.

## Files

| File | Holds |
| --- | --- |
| `contract-fixtures/api/generated-clients.openapi.json` | The part of the admin-api description the listed paths need. Written by the sync. |
| `names.yaml` | The areas, their paths and the public names that cannot be derived. |
| `php-arguments.json` | The PHP constructor argument order that shipped. The generator updates it: a new optional argument goes last, so positional callers are never shifted. |
| `description.py` | Reads the description into models and operations. |
| `generate.py`, `templates/` | Render, format, then write or compare. |

## Rules

- Never edit a generated file. Change the API description, `names.yaml` or a template.
- Anything the reader does not know stops the run and names the place. Nothing is written.
- An inline enum is named after its type and field: `Thing.state` becomes `ThingState`. If that name is taken,
  name the enum in Custd's description.
- A field that may be null is nullable in every language. A null list reads as an empty list.

## Add an area

1. Add its paths and operation names to `names.yaml`.
2. Run `just sync-api-contract`, so the description holds its operations.
3. Delete the handwritten client in the same change, and export the generated one from the SDK's entry point.

The templates send text query parameters and request bodies of plain values and lists of text. Extend them, with
a test, when an area needs more.
